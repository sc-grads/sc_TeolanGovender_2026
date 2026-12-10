import json
import secrets
import requests
from flask import Response, current_app, request, stream_with_context
from flask.views import MethodView
from flask_jwt_extended import get_jwt_identity, jwt_required
from flask_smorest import Blueprint, abort

from chatbot.chatbot_logic import build_messages
from chatbot.customer_context import (
    format_customer_context,
    retrieve_customer_orders,
    select_customer_order,
)
from chatbot.services.conversation_service import (
    get_conversation_messages,
    get_or_create_conversation,
    save_chat_messages,
)
from chatbot.services.intent_detection import understand_query
from chatbot.services.ollama_service import stream_response
from chatbot.utils.message_utils import get_message_products
from db import db
from models.chat_message import ChatMessageModel
from models.conversation import ConversationModel
from rag.retriever import retrieve_products

blp = Blueprint("chatbot", __name__, description="AI Chatbot operations")


def format_catalogue_response(products, retrieval_succeeded=True):
    """
    Build catalogue responses directly from verified SQL products.
    """
    if not retrieval_succeeded:
        return (
            "I'm having trouble retrieving the product catalogue "
            "right now. Please try again shortly."
        )
    if not products:
        return (
            "I couldn't find any matching products in our "
            "current catalogue."
        )
    response = ["Here's what I found in our current catalogue:\n"]
    for product in products:
        name = product.get("name", "Unnamed product")
        category = product.get("category", "Uncategorised")
        price = product.get("price")
        quantity = product.get("quantity")
        try:
            price_text = f"R{float(price):,.2f}"
        except (TypeError, ValueError):
            price_text = "Price unavailable"
        if quantity is None:
            stock_text = "Stock information unavailable"
        elif quantity > 0:
            stock_text = f"{quantity} in stock"
        else:
            stock_text = "Out of stock"
        response.append(
            f"- **{name}** ({category}) — "
            f"{price_text} | {stock_text}"
        )
    return "\n".join(response)


def _build_catalogue_status_note(catalogue_retrieval_succeeded, retrieved_products):
    """
    Provide explicit grounding instructions for Ollama based on SQL retrieval outcome.
    """
    if not catalogue_retrieval_succeeded:
        return (
            "Catalogue retrieval failed due to a backend error. "
            "Do not invent or fabricate any product names, specifications, prices, or stock quantities."
        )
    if not retrieved_products:
        return (
            "Catalogue retrieval succeeded, but no matching products were returned. "
            "Do not fabricate products or claim products are unavailable solely because no matches were found; "
            "you may answer general technology questions if applicable without inventing catalogue items."
        )
    return (
        "SQL catalogue products are provided for this request. "
        "Use the retrieved product details accurately when evaluating, comparing, or recommending products, "
        "and combine with general technology knowledge when helpful without inventing product specifications."
    )


@blp.route("/chat")
class Chatbot(MethodView):

    @jwt_required(optional=True)
    def post(self):

        data = request.get_json()

        if not data or not isinstance(data.get("message"), str):
            abort(400, message="A message is required.")

        user_message = data["message"].strip()

        if not user_message:
            abort(400, message="Message cannot be empty.")

        conversation_id = data.get("conversation_id")
        guest_token = data.get("guest_token")

        # Identify the current user through JWT.
        identity = get_jwt_identity()

        current_app.logger.info(
            "CHATBOT AUTHENTICATION: identity=%s",
            identity
        )

        if identity is not None:
            user_id = int(identity)
            guest_token = None
        else:
            user_id = None

        try:

            # Retrieve or create the conversation.
            conversation, guest_token = get_or_create_conversation(
                conversation_id=conversation_id,
                user_id=user_id,
                guest_token=guest_token
            )

            # Determine the user's intent using AI understanding.
            query_intent = understand_query(user_message)

            current_app.logger.info(
                "AI QUERY INTENT: intent=%s, product_query=%s, brand=%s, sort_by=%s, sort_order=%s, in_stock_only=%s, exact_product=%s",
                query_intent.get("intent"),
                query_intent.get("product_query"),
                query_intent.get("brand"),
                query_intent.get("sort_by"),
                query_intent.get("sort_order"),
                query_intent.get("in_stock_only"),
                query_intent.get("exact_product")
            )

            intent_name = query_intent.get("intent")
            order_intent = (intent_name == "order")
            catalogue_intent = (intent_name == "catalogue")
            general_intent = (intent_name == "general")
            other_intent = (intent_name == "other")

            # Retrieve catalogue products only for catalogue intent; general intent stays independent.
            retrieved_products = []
            catalogue_retrieval_succeeded = True

            if catalogue_intent:

                try:

                    retrieved_products = retrieve_products(
                        user_message,
                        limit=10
                    )

                except Exception:
                    catalogue_retrieval_succeeded = False
                    retrieved_products = []
                    current_app.logger.exception(
                        "Product retrieval failed."
                    )

            elif general_intent:

                retrieved_products = []

            # Retrieve previous conversation messages.
            previous_messages = get_conversation_messages(
                conversation.conversation_id
            )

            # Retrieve authenticated customer's orders.
            customer_orders = []

            try:

                if user_id is not None:

                    customer_orders = retrieve_customer_orders(
                        user_id=user_id,
                        limit=5
                    )

                current_app.logger.info(
                    "CHATBOT USER ID: %s | ORDERS FOUND: %s",
                    user_id,
                    len(customer_orders)
                )

                customer_context = format_customer_context(
                    customer_orders,
                    authenticated=user_id is not None
                )

            except Exception:

                current_app.logger.exception(
                    "Customer order retrieval failed."
                )

                customer_context = (
                    "Customer order information could not be retrieved. "
                    "Do not guess or invent order details."
                )

            # Select the specific order requested and determine response products.
            selected_order = None
            response_products = []

            if order_intent:

                selected_order = select_customer_order(
                    user_message,
                    customer_orders
                )

                if selected_order:

                    response_products = selected_order["items"]

                    # Give the AI only the selected order.
                    customer_context = format_customer_context(
                        [selected_order],
                        authenticated=user_id is not None
                    )

                elif user_id is not None and customer_orders:

                    customer_context = (
                        "No order matching the customer's request "
                        "was found. Do not invent or substitute another order."
                    )

                elif user_id is not None:

                    customer_context = (
                        "No orders were found for this customer. "
                        "Do not invent order details."
                    )

            elif catalogue_intent:

                response_products = retrieved_products

            elif general_intent or other_intent:

                response_products = []

            # Attach catalogue retrieval status guidance for Ollama without altering saved user_message.
            model_context = customer_context
            if catalogue_intent:
                catalogue_note = _build_catalogue_status_note(
                    catalogue_retrieval_succeeded=catalogue_retrieval_succeeded,
                    retrieved_products=retrieved_products,
                )
                model_context = (
                    f"{customer_context}\n\n{catalogue_note}".strip()
                    if customer_context
                    else catalogue_note
                )

            # Construct the complete prompt.
            messages = build_messages(
                previous_messages=previous_messages,
                user_message=user_message,
                products=retrieved_products,
                customer_context=model_context
            )

            current_app.logger.info(
                "CATALOGUE INTENT: %s",
                catalogue_intent
            )

            current_app.logger.info(
                "RESPONSE PRODUCTS COUNT: %s",
                len(response_products)
            )

            current_app.logger.info(
                "RESPONSE PRODUCTS: %s",
                [product["name"] for product in response_products]
            )

            # Capture the conversation ID before streaming starts.
            conversation_id_value = conversation.conversation_id

            # Prepare conversation metadata using verified SQL/order products only.
            metadata = {
                "conversation_id": conversation_id_value,
                "guest_token": (
                    guest_token if user_id is None else None
                ),
                "products": response_products
            }

            def generate():

                assistant_reply = ""

                try:

                    # Send conversation details and products first.
                    yield (
                        "event: metadata\n"
                        f"data: {json.dumps(metadata, default=str)}\n\n"
                    )

                    if other_intent:
                        assistant_reply = (
                            "I'm TechTraders' shopping assistant. "
                            "I can help you with our products, product availability, "
                            "shopping questions and your orders. I can't assist with "
                            "unrelated topics, but I'm happy to help with anything related to TechTraders."
                        )
                        yield (
                            "event: token\n"
                            f"data: {json.dumps({'content': assistant_reply})}\n\n"
                        )
                    # Stream responses through Ollama for catalogue, order, and general intents.
                    else:
                        for chunk in stream_response(messages):
                            assistant_reply += chunk
                            yield (
                                "event: token\n"
                                f"data: {json.dumps({'content': chunk})}\n\n"
                            )

                except requests.exceptions.Timeout:

                    db.session.rollback()

                    current_app.logger.exception(
                        "Ollama response timed out."
                    )

                    yield (
                        "event: error\n"
                        f"data: {json.dumps({'message': 'The AI assistant took too long to respond.'})}\n\n"
                    )

                    return

                except requests.exceptions.ConnectionError:

                    db.session.rollback()

                    current_app.logger.exception(
                        "Could not connect to Ollama."
                    )

                    yield (
                        "event: error\n"
                        f"data: {json.dumps({'message': 'Could not connect to the AI service.'})}\n\n"
                    )

                    return

                except requests.exceptions.RequestException:

                    db.session.rollback()

                    current_app.logger.exception(
                        "Ollama request failed."
                    )

                    yield (
                        "event: error\n"
                        f"data: {json.dumps({'message': 'An error occurred while communicating with the AI service.'})}\n\n"
                    )

                    return

                except Exception:

                    db.session.rollback()

                    current_app.logger.exception(
                        "Unexpected chatbot generation error."
                    )

                    yield (
                        "event: error\n"
                        f"data: {json.dumps({'message': 'An unexpected error occurred while generating the response.'})}\n\n"
                    )

                    return

                # Save the completed conversation.
                try:

                    save_chat_messages(
                        conversation_id=conversation_id_value,
                        user_message=user_message,
                        assistant_reply=assistant_reply,
                        products=response_products
                    )

                    current_app.logger.info(
                        "CHATBOT RESPONSE SAVED: conversation_id=%s",
                        conversation_id_value
                    )

                except Exception:

                    db.session.rollback()

                    current_app.logger.exception(
                        "Failed to save chatbot conversation."
                    )

                    yield (
                        "event: error\n"
                        f"data: {json.dumps({'message': 'The response was generated, but could not be saved.'})}\n\n"
                    )

                    return

                # Tell the frontend generation has finished.
                yield "event: done\ndata: {}\n\n"

            # Return the streaming response.
            return Response(
                stream_with_context(generate()),
                mimetype="text/event-stream",
                headers={
                    "Cache-Control": "no-cache",
                    "X-Accel-Buffering": "no"
                }
            )

        except Exception:

            db.session.rollback()

            current_app.logger.exception(
                "Chatbot request preparation failed."
            )

            raise


@blp.route("/chat/history")
class ChatbotHistory(MethodView):

    @jwt_required(optional=True)
    def get(self):

        conversation_id = request.args.get("conversation_id")
        guest_token = request.headers.get("X-Guest-Token")

        if not conversation_id:
            abort(400, message="Conversation ID is required.")

        try:
            conversation_id = int(conversation_id)

        except (ValueError, TypeError):
            abort(400, message="Invalid conversation ID.")

        # Identify the current user.
        identity = get_jwt_identity()

        if identity is not None:
            user_id = int(identity)
        else:
            user_id = None

        # Retrieve the conversation.
        conversation = ConversationModel.query.filter_by(
            conversation_id=conversation_id
        ).first()

        if not conversation:
            abort(404, message="Conversation not found.")

        # Verify conversation ownership.
        if user_id is not None:

            if conversation.user_id != user_id:
                abort(403, message="You cannot access this conversation.")

        else:

            if (
                conversation.user_id is not None
                or not guest_token
                or not secrets.compare_digest(
                    conversation.guest_token or "",
                    guest_token
                )
            ):
                abort(403, message="You cannot access this conversation.")

        # Retrieve the latest 100 messages in chronological order.
        messages = (
            ChatMessageModel.query
            .filter_by(conversation_id=conversation_id)
            .order_by(
                ChatMessageModel.created_at.desc(),
                ChatMessageModel.message_id.desc()
            )
            .limit(100)
            .all()
        )

        messages.reverse()

        return {
            "conversation_id": conversation_id,
            "messages": [
                {
                    "role": message.role,
                    "content": message.content,
                    "products": get_message_products(message),
                    "created_at": message.created_at.isoformat()
                }
                for message in messages
                if message.role in ("user", "assistant")
            ]
        }, 200


    
@blp.route("/chat/reset")
class ChatbotReset(MethodView):

    @jwt_required(optional=True)
    def delete(self):

        identity = get_jwt_identity()
        guest_token = request.headers.get("X-Guest-Token")

        try:

            # Identify all conversations belonging to this customer.
            if identity is not None:

                user_id = int(identity)

                conversations = ConversationModel.query.filter_by(
                    user_id=user_id
                ).all()

            else:

                if not guest_token:
                    abort(
                        400,
                        message="Guest token is required."
                    )

                conversations = ConversationModel.query.filter_by(
                    guest_token=guest_token,
                    user_id=None
                ).all()

            # Delete conversations individually so SQLAlchemy's
            # delete-orphan cascade also removes their messages.
            deleted_count = len(conversations)

            for conversation in conversations:
                db.session.delete(conversation)

            db.session.commit()

            current_app.logger.info(
                "CHATBOT MEMORY RESET: deleted %s conversations.",
                deleted_count
            )

            return {
                "message": "Chatbot memory successfully reset.",
                "deleted_conversations": deleted_count
            }, 200

        except Exception:

            db.session.rollback()

            current_app.logger.exception(
                "Failed to reset chatbot memory."
            )

            raise
