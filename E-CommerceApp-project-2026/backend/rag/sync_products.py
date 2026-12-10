from app import create_app
from rag.product_indexer import index_products

app = create_app()

with app.app_context():
    index_products()
