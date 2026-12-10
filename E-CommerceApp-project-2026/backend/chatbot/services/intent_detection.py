
import json
import math
import logging
import requests

# Local Ollama configuration
OLLAMA_URL = "http://localhost:11434/api/chat"
MODEL_NAME = "qwen2.5:3b"

logger = logging.getLogger(__name__)

# Safe fallback dictionary in case of errors or validation failures
FALLBACK_INTENT = {
    "intent": "other",
    "product_query": None,
    "brand": None,
    "min_price": None,
    "max_price": None,
    "sort_by": None,
    "sort_order": None,
    "in_stock_only": False,
    "exact_product": False
}

# Questions about policies and shopping procedures that should
# always be classified as general rather than order or catalogue.
GENERAL_POLICY_PHRASES = [
    "refund",
    "return policy",
    "return an item",
    "return a product",
    "how do i return",
    "how can i return",
    "order cancellation policy",
    "cancellation policy",
    "how do i cancel an order",
    "how can i cancel an order",
    "how do i cancel my order",
    "how can i cancel my order",
    "cancel an order",
    "cancel my order",
    "payment method",
    "payment options",
    "shipping policy",
    "delivery policy",
    "warranty policy",
    "customer support",
    "customer service",
    "contact details",
    "contact information",
    "support email",
    "support number",
    "company email",
    "company phone number",
    "how do i contact",
    "how can i contact"
]


def normalize_optional_string(val):
    """
    Normalise string values 'null', 'none', and empty strings to Python None.
    Do not convert arbitrary strings to None.
    """
    if val is None:
        return None
    if isinstance(val, str):
        cleaned = val.strip().lower()
        if cleaned in ("null", "none", ""):
            return None
    return val


def understand_query(message):
    """
    Determines the customer's intent and extracts entity parameters.

    Common policy and shopping-process questions are classified
    deterministically before sending the message to Qwen through Ollama.
    Other questions are classified by Qwen.
    """
    if not message or not isinstance(message, str):
        logger.warning("Validation failed: message is empty or not a string.")
        return FALLBACK_INTENT.copy()

    # Deterministic classification for policy and shopping-process questions
    normalized_message = message.lower().strip()

    if any(phrase in normalized_message for phrase in GENERAL_POLICY_PHRASES):
        logger.info(
            "Deterministic intent classification: general (policy/shopping question)"
        )
        return {
            **FALLBACK_INTENT,
            "intent": "general"
        }

    system_prompt = (
        "You are an intent detection and entity extraction engine for an e-commerce chatbot. "
        "Analyze the user's message and return a JSON object with exactly these keys:\n"
        "{\n"
        '  "intent": "<catalogue|order|general|other>",\n'
        '  "product_query": "<string or null>",\n'
        '  "brand": "<string or null>",\n'
        '  "min_price": <number or null>,\n'
        '  "max_price": <number or null>,\n'
        '  "sort_by": "<price|relevance|null>",\n'
        '  "sort_order": "<ascending|descending|null>",\n'
        '  "in_stock_only": <true|false>,\n'
        '  "exact_product": <true|false>\n'
        "}\n\n"
        "Guidelines & Intent Definitions:\n"
        "- intent:\n"
        "  * catalogue: Product searches, product recommendations, product availability questions and requests to browse products.\n"
        "  * order: Questions about the customer's orders, purchases, order status, delivery or tracking.\n"
        "  * general: Technology-related questions and questions directly related to TechTraders, its services, policies or shopping process.\n"
        "    Policy and shopping-process questions MUST be classified as general, NOT catalogue. This includes refunds, returns, cancellations, warranties, payment methods, shipping policies, customer support, contact details and account procedures.\n"
        "    Mentioning a product, order or shopping-related term does NOT automatically make a question catalogue-related.\n"
        "    Classify according to what the customer wants to know, not simply the keywords they use.\n"
        "  * other: Unrelated questions outside the TechTraders shopping assistant's purpose, including history, geography, celebrities, entertainment, unrelated general knowledge and mathematics.\n\n"
        "Examples:\n"
        "- \"What laptops do you sell?\" -> catalogue\n"
        "- \"Do you stock Apple products?\" -> catalogue\n"
        "- \"Show me your Xbox controllers.\" -> catalogue\n"
        "- \"Where is my latest order?\" -> order\n"
        "- \"Explain the difference between RAM and ROM.\" -> general\n"
        "- \"How do I reset my Windows password?\" -> general\n"
        "- \"What is your order cancellation policy?\" -> general\n"
        "- \"How do I apply for a refund?\" -> general\n"
        "- \"What is your return policy?\" -> general\n"
        "- \"What payment methods do you accept?\" -> general\n"
        "- \"What is your customer support email?\" -> general\n"
        "- \"How do I cancel an order?\" -> general\n"
        "- \"Hello, how are you?\" -> other\n"
        "- \"Who is Cleopatra?\" -> other\n"
        "- \"What is the capital of France?\" -> other\n\n"
        "- product_query: Product name, category, or description requested. Use JSON null, not the string \"null\", when irrelevant.\n"
        "- brand: Brand explicitly mentioned (e.g., Samsung, Apple, Sony, Dell). Extract any explicitly mentioned brand even if not in the catalogue. Use JSON null, not the string \"null\", otherwise.\n"
        "- min_price / max_price: Numeric values in ZAR, without currency symbols. Use JSON null, not the string \"null\", when no constraint exists.\n"
        "- sort_by: 'price' when the customer requests cheapest, most expensive, lowest-priced or highest-priced products; 'relevance' for ordinary product searches; or JSON null when no sorting is requested.\n"
        "- sort_order: 'ascending' for cheapest/lowest first, 'descending' for most expensive/highest first, or JSON null.\n"
        "- in_stock_only: True ONLY when the customer explicitly asks for products that are in stock, available now, or available for purchase. Asking 'Do you stock Apple products?' or 'Do you have Samsung phones?' must NOT set in_stock_only to true. Default to false.\n"
        "- exact_product: True when asking about a specific named product model or exact item. Default to false.\n"
        "Do not invent brands, product names, or prices. Only extract information explicitly present or reasonably implied."
    )

    payload = {
        "model": MODEL_NAME,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": message}
        ],
        "format": "json",
        "options": {
            "temperature": 0.0
        },
        "stream": False
    }

    try:
        response = requests.post(OLLAMA_URL, json=payload, timeout=60.0)
        response.raise_for_status()

        resp_data = response.json()
        content = resp_data.get("message", {}).get("content", "")

        try:
            parsed = json.loads(content)
        except json.JSONDecodeError as jde:
            logger.error("JSON decode error from model response: %s.", jde)
            return FALLBACK_INTENT.copy()

        if not isinstance(parsed, dict):
            logger.warning("Validation failed: parsed response is not a dictionary.")
            return FALLBACK_INTENT.copy()

        expected_fields = {
            "intent", "product_query", "brand", "min_price", "max_price",
            "sort_by", "sort_order", "in_stock_only", "exact_product"
        }

        if set(parsed.keys()) != expected_fields:
            logger.warning("Validation failed: field keys mismatch. Received: %s", list(parsed.keys()))
            return FALLBACK_INTENT.copy()

        # Validate allowed intent values
        intent = parsed.get("intent")
        if intent not in ["catalogue", "order", "general", "other"]:
            logger.warning("Validation failed: invalid intent value: %s", intent)
            return FALLBACK_INTENT.copy()

        # Normalise and validate optional string fields
        product_query = normalize_optional_string(parsed.get("product_query"))
        if product_query is not None and not isinstance(product_query, str):
            logger.warning("Validation failed: product_query is not a valid string or null.")
            return FALLBACK_INTENT.copy()

        brand = normalize_optional_string(parsed.get("brand"))
        if brand is not None and not isinstance(brand, str):
            logger.warning("Validation failed: brand is not a valid string or null.")
            return FALLBACK_INTENT.copy()

        # Strict boolean validation with None normalisation to False
        in_stock_only = parsed.get("in_stock_only")
        if in_stock_only is None:
            in_stock_only = False
        elif type(in_stock_only) is not bool:
            logger.warning("Validation failed: in_stock_only is not a boolean. Type: %s", type(in_stock_only))
            return FALLBACK_INTENT.copy()

        exact_product = parsed.get("exact_product")
        if exact_product is None:
            exact_product = False
        elif type(exact_product) is not bool:
            logger.warning("Validation failed: exact_product is not a boolean. Type: %s", type(exact_product))
            return FALLBACK_INTENT.copy()

        # Strict price validation: numeric only (excluding bools), non-negative, non-NaN, non-inf
        def validate_price(val):
            if val is None:
                return True, None
            if isinstance(val, bool) or not isinstance(val, (int, float)):
                return False, None
            if math.isnan(val) or math.isinf(val) or val < 0:
                return False, None
            return True, val

        valid_min, min_val = validate_price(parsed.get("min_price"))
        if not valid_min:
            logger.warning("Validation failed: invalid min_price value.")
            return FALLBACK_INTENT.copy()

        valid_max, max_val = validate_price(parsed.get("max_price"))
        if not valid_max:
            logger.warning("Validation failed: invalid max_price value.")
            return FALLBACK_INTENT.copy()

        # Ensure min_price does not exceed max_price when both are provided
        if min_val is not None and max_val is not None and min_val > max_val:
            logger.warning("Validation failed: min_price exceeds max_price.")
            return FALLBACK_INTENT.copy()

        # Normalise and validate allowed sort_by and sort_order values
        sort_by = normalize_optional_string(parsed.get("sort_by"))
        if sort_by not in ["price", "relevance", None]:
            logger.warning("Validation failed: invalid sort_by value: %s", sort_by)
            return FALLBACK_INTENT.copy()

        sort_order = normalize_optional_string(parsed.get("sort_order"))
        if sort_order not in ["ascending", "descending", None]:
            logger.warning("Validation failed: invalid sort_order value: %s", sort_order)
            return FALLBACK_INTENT.copy()

        # Return validated structured dictionary
        result = {
            "intent": intent,
            "product_query": product_query,
            "brand": brand,
            "min_price": min_val,
            "max_price": max_val,
            "sort_by": sort_by,
            "sort_order": sort_order,
            "in_stock_only": in_stock_only,
            "exact_product": exact_product
        }
        return result

    except requests.RequestException as re:
        logger.error("Ollama HTTP request exception: %s", re)
        return FALLBACK_INTENT.copy()
    except Exception as e:
        logger.exception("Unexpected error in understand_query: %s", e)
        return FALLBACK_INTENT.copy()


def get_requested_order_index(message):
    """
    Determine which order the customer is referring to.
    Orders are assumed to be sorted newest first.
    """

    message = message.lower()

    previous_order_phrases = [
        "order before this",
        "order before that",
        "previous order",
        "prior order",
        "one before",
        "order before my last",
        "second most recent",
        "second latest"
    ]

    if any(phrase in message for phrase in previous_order_phrases):
        return 1

    return 0
