import json
import secrets

from flask_smorest import abort
from sqlalchemy import desc

from db import db
from models.conversation import ConversationModel
from models.chat_message import ChatMessageModel

from decimal import Decimal
from datetime import date, datetime


MAX_HISTORY = 20


def get_or_create_conversation(
    conversation_id,
    user_id,
    guest_token
):
    """
    Retrieve an existing conversation or create a new one.
    Verifies that the conversation belongs to the current user.
    """

    if conversation_id is not None:

        conversation = ConversationModel.query.filter_by(
            conversation_id=conversation_id
        ).first()

        if not conversation:
            abort(404, message="Conversation not found.")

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

        return conversation, guest_token

    # Create a new conversation.
    if user_id is None:
        guest_token = secrets.token_urlsafe(32)

    conversation = ConversationModel(
        user_id=user_id,
        guest_token=guest_token
    )

    db.session.add(conversation)
    db.session.commit()

    return conversation, guest_token


def get_conversation_messages(conversation_id, limit=MAX_HISTORY):
    """
    Retrieve previous messages in chronological order.
    """

    messages = (
        ChatMessageModel.query
        .filter_by(conversation_id=conversation_id)
        .order_by(
            desc(ChatMessageModel.created_at),
            desc(ChatMessageModel.message_id)
        )
        .limit(limit)
        .all()
    )

    messages.reverse()

    return messages


def json_serializer(value):
    """
    Convert unsupported Python objects into JSON-compatible values.
    """

    if isinstance(value, Decimal):
        return float(value)

    if isinstance(value, (datetime, date)):
        return value.isoformat()

    raise TypeError(
        f"Object of type {type(value).__name__} is not JSON serializable"
    )





def save_chat_messages(
    conversation_id,
    user_message,
    assistant_reply,
    products
):
    """
    Save the user's message and assistant response.
    Uses the conversation ID rather than a SQLAlchemy object,
    avoiding detached-instance errors during streaming.
    """

    try:

        print("CHAT SAVE: Starting...")

        serialized_products = json.dumps(
            products or [],
            default=str,
            ensure_ascii=False
        )

        print("CHAT SAVE: Products serialized successfully.")

        user_chat = ChatMessageModel(
            conversation_id=conversation_id,
            role="user",
            content=user_message
        )

        assistant_chat = ChatMessageModel(
            conversation_id=conversation_id,
            role="assistant",
            content=assistant_reply,
            products_json=serialized_products
        )

        db.session.add(user_chat)
        db.session.add(assistant_chat)

        # Retrieve the conversation using the active database session.
        conversation = db.session.get(
            ConversationModel,
            conversation_id
        )

        if conversation is None:
            raise ValueError(
                f"Conversation {conversation_id} no longer exists."
            )

        conversation.updated_at = db.func.getdate()

        db.session.commit()

        print("CHAT SAVE: Database commit successful.")

    except Exception as error:

        db.session.rollback()

        print("CHAT SAVE ERROR:", repr(error))

        raise