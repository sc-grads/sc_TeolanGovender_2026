from models.product import ProductModel
from models.category import CategoryModel
from models.order import OrderModel
from models.user import UserModel
from sqlalchemy import or_


def get_product_count():
    """Return the total number of products in the catalogue."""
    return ProductModel.query.count()


def search_products(query):
    """
    Search the actual catalogue using product names and categories.
    This complements semantic RAG retrieval for exact stock questions.
    """

    query = query.strip()

    if not query:
        return []

    products = (
        ProductModel.query
        .join(CategoryModel)
        .filter(
            or_(
                ProductModel.name.ilike(f"%{query}%"),
                CategoryModel.name.ilike(f"%{query}%")
            )
        )
        .all()
    )

    return [
        {
            "name": product.name,
            "category": product.category.name if product.category else "Uncategorized",
            "price": float(product.price),
            "quantity": product.quantity
        }
        for product in products
    ]


def get_purchase_history(user_id, limit=5):
    """Retrieve the authenticated customer's latest orders."""

    orders = (
        OrderModel.query
        .filter_by(user_id=user_id)
        .order_by(OrderModel.order_date.desc())
        .limit(limit)
        .all()
    )

    history = []

    for order in orders:

        items = []

        for item in order.items:

            items.append({
                "product": item.product.name if item.product else "Unknown product",
                "quantity": item.quantity,
                "price": float(item.order_price)
            })

        history.append({
            "order_date": order.order_date.strftime("%d %B %Y"),
            "status": order.status,
            "total": float(order.order_amount),
            "items": items
        })

    return history
