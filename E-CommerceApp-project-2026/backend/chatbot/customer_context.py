from sqlalchemy import desc

from models.order import OrderModel


def retrieve_customer_orders(user_id, limit=5):
    """
    Retrieve the authenticated customer's most recent orders.
    Orders are returned newest first.
    """

    if user_id is None:
        return []

    orders = (
        OrderModel.query
        .filter_by(user_id=user_id)
        .order_by(
            desc(OrderModel.order_date),
            desc(OrderModel.order_id)
        )
        .limit(limit)
        .all()
    )

    customer_orders = []

    for order in orders:
        items = []

        for item in order.items:
            product = item.product

            if product is None:
                continue

            items.append({
                "product_id": product.product_id,
                "product_name": product.name,
                "name": product.name,
                "description": product.description,
                "image_url": product.image_url,
                "category": (
                    product.category.name
                    if product.category
                    else "Uncategorized"
                ),
                "price": float(product.price),
                "order_price": float(item.order_price),
                "quantity": item.quantity,
                "stock_quantity": product.quantity
            })

        customer_orders.append({
            "order_id": order.order_id,
            "order_date": (
                order.order_date.isoformat()
                if order.order_date else None
            ),
            "total": float(order.order_amount),
            "status": order.status,
            "items": items
        })

    return customer_orders


def select_customer_order(message, orders):
    """
    Select the order requested by the customer.
    Orders must be sorted newest first.
    """

    if not orders:
        return None

    message = message.lower().strip()

    # First order means the oldest order.
    first_order_phrases = [
        "my first order",
        "the first order",
        "my earliest order",
        "first order i placed"
    ]

    if any(phrase in message for phrase in first_order_phrases):
        return orders[-1]

    # Previous order means the second most recent order.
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
        return orders[1] if len(orders) > 1 else None

    # Filter orders by their requested status.
    statuses = [
        "delivered",
        "cancelled",
        "shipped",
        "processing",
        "paid"
    ]

    for status in statuses:

        if status in message:

            matching_orders = [
                order for order in orders
                if order["status"].lower() == status
            ]

            return matching_orders[0] if matching_orders else None

    # Default to the most recent order.
    return orders[0]


def format_customer_context(orders, authenticated=True):
    """
    Format selected customer order data for the language model.
    """

    if not authenticated:
        return (
            "The customer is not authenticated. "
            "No customer-specific order information is available."
        )

    if not orders:
        return "No matching orders were found for this customer."

    context = []

    for order in orders:

        items = []

        for item in order["items"]:
            items.append(
                f"- {item['product_name']}: "
                f"quantity {item['quantity']}, "
                f"unit price R{item['order_price']:.2f}"
            )

        context.append(
            f"""
SELECTED CUSTOMER ORDER

Database Order ID: {order['order_id']}
Date: {order['order_date']}
Status: {order['status']}
Order total: R{order['total']:.2f}

Products:
{chr(10).join(items) if items else "No product details available."}
"""
        )

    return "\n".join(context)