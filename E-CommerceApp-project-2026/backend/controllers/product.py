
from flask.views import MethodView
from flask import request
from flask_jwt_extended import get_jwt, jwt_required
from flask_smorest import Blueprint, abort
from sqlalchemy.exc import SQLAlchemyError
from utils.employee_required import employee_required
from services.tavily_service import compare_product
from services.tavily_service import find_youtube_reviews
from models.ai_product_cache import AIProductCache
from datetime import datetime, timedelta
import json

from db import db
from models import ProductModel
from schemas import ProductSchema, UpdateProductSchema

blp = Blueprint("products", __name__, description="Operations on products")


@blp.route("/product/<string:product_id>")
class product(MethodView):
    @blp.response(200, ProductSchema)
    def get(self, product_id):
        # employee_required()
        prod = ProductModel.query.get_or_404(product_id)
        return prod

    @jwt_required()
    def delete(self, product_id):
        # jwt = get_jwt()
        # if not jwt.get("is_admin"):
        #     abort(401, message="Admin privilege required.")

        product = ProductModel.query.get_or_404(product_id)
        db.session.delete(product)
        db.session.commit()
        return {"message": "product deleted."}

    @blp.arguments(ProductSchema)
    @blp.response(200, ProductSchema)
    def put(self, product_data, product_id):
        employee_required()

        product = ProductModel.query.get_or_404(product_id)

        for key, value in product_data.items():
            setattr(product, key, value)

        db.session.commit()
        return product


@blp.route("/product/<string:product_id>/compare")
class ProductCompare(MethodView):

    def get(self, product_id):
        product = ProductModel.query.get_or_404(product_id)

        cache = AIProductCache.query.filter_by(
            product_id=product.product_id
        ).first()

        if (
            cache
            and cache.competitor_data
            and cache.updated_at > datetime.utcnow() - timedelta(days=30)
        ):
            return json.loads(cache.competitor_data)

        results = compare_product(
            product.name,
            product.image_url
        )

        if not cache:
            cache = AIProductCache(product_id=product.product_id)
            db.session.add(cache)

        cache.competitor_data = json.dumps(results)
        db.session.commit()

        return results


@blp.route("/product/<string:product_id>/reviews")
class ProductReviews(MethodView):

    def get(self, product_id):
        product = ProductModel.query.get_or_404(product_id)

        cache = AIProductCache.query.filter_by(
            product_id=product.product_id
        ).first()

        if (
            cache
            and cache.review_data
            and cache.updated_at > datetime.utcnow() - timedelta(days=30)
        ):
            return json.loads(cache.review_data)

        results = find_youtube_reviews(product.name)

        if not cache:
            cache = AIProductCache(product_id=product.product_id)
            db.session.add(cache)

        cache.review_data = json.dumps(results)
        db.session.commit()

        return results


@blp.route("/product")
class ProductList(MethodView):

    
    def get(self):
        # Read pagination and search parameters
        search = request.args.get("search", "").strip()
    
        try:
            page = int(request.args.get("page", 1))
            per_page = int(request.args.get("per_page", 8))
        except (TypeError, ValueError):
            abort(400, message="Page and per_page must be valid integers.")
    
        if page < 1:
            abort(400, message="Page must be greater than 0.")
    
        if per_page < 1:
            abort(400, message="per_page must be greater than 0.")
    
        per_page = min(per_page, 100)
    
        # Start with the product query
        query = ProductModel.query
    
        # Apply server-side search when a search term is provided
        if search:
            search_term = f"%{search}%"
    
            query = query.filter(
                db.or_(
                    ProductModel.name.ilike(search_term),
                    ProductModel.description.ilike(search_term),
                    ProductModel.product_id.cast(db.String).ilike(search_term)
                )
            )
    
        # Count products after applying search
        total_products = query.count()
    
        total_pages = (
            (total_products + per_page - 1) // per_page
        )
    
        # Retrieve only the requested page
        products = (
            query
            .order_by(ProductModel.product_id)
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )
    
        return {
            "products": ProductSchema(many=True).dump(products),
            "pagination": {
                "current_page": page,
                "per_page": per_page,
                "total_products": total_products,
                "total_pages": total_pages,
                "has_next": page < total_pages,
                "has_previous": page > 1
            }
        }
    

    @jwt_required()
    @blp.arguments(ProductSchema)
    @blp.response(201, ProductSchema)
    def post(self, product_data):
        employee_required()
        product = ProductModel(**product_data)

        try:
            db.session.add(product)
            db.session.commit()
        except SQLAlchemyError:
            db.session.rollback()
            abort(500, message="An error occurred while inserting the product.")

        return product