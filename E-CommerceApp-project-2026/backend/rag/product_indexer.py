
from models.product import ProductModel

from rag.vector_store import (
    product_collection,
    generate_embeddings
)


def index_products():
    """Read products from SQL Server and index them in ChromaDB."""

    products = ProductModel.query.all()

    if not products:
        print("No products found.")
        return

    batch_size = 50

    for start in range(0, len(products), batch_size):
        batch = products[start:start + batch_size]

        documents = []
        metadata = []
        ids = []

        for product in batch:

            category_name = (
                product.category.name
                if product.category
                else "Uncategorized"
            )

            brand = (product.brand or "Generic").strip() or "Generic"

            # Combine relevant product information.
            document = (
                f"Product: {product.name}. "
                f"Brand: {brand}. "
                f"Category: {category_name}. "
                f"Description: {product.description}"
            )

            documents.append(document)

            metadata.append({
                "product_id": product.product_id,
                "brand": brand,
                "category_id": product.category_id,
                "category_name": category_name
            })

            ids.append(str(product.product_id))

        embeddings = generate_embeddings(documents)

        product_collection.upsert(
            ids=ids,
            documents=documents,
            embeddings=embeddings,
            metadatas=metadata
        )

    print(f"Successfully indexed {len(products)} products.")
