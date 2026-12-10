import json

from flask import current_app


def get_message_products(message):
    """
    Retrieve structured products saved with a chat message.
    Handles older messages and invalid JSON safely.
    """

    if not message.products_json:
        return []

    try:
        products = json.loads(message.products_json)

        return products if isinstance(products, list) else []

    except (json.JSONDecodeError, TypeError):

        current_app.logger.warning(
            "Invalid product JSON for chat message %s",
            message.message_id
        )

        return []
