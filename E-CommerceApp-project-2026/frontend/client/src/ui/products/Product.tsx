
import { useEffect, useState } from "react";
import { config } from "../../../config";
import { type ProductProps } from "../../../type";
import ProductCard from "./ProductCard";

interface Pagination {
  current_page: number;
  per_page: number;
  total_products: number;
  total_pages: number;
  has_next: boolean;
  has_previous: boolean;
}

const Product = () => {
  const [products, setProducts] = useState<ProductProps[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const productsPerPage = 8;

  // Fetch products whenever the page changes
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `${config.baseUrl}/product?page=${page}&per_page=${productsPerPage}`
        );

        if (!response.ok) {
          throw new Error("Failed to fetch products.");
        }

        const data = await response.json();

        setProducts(data.products);
        setPagination(data.pagination);
      } catch (err) {
        console.error("Error fetching products:", err);
        setError("Unable to load products. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, [page]);

  // Scroll to the top when the page changes
  useEffect(() => {
    if (page === 1) return;

    const productsSection = document.getElementById("products-section");

    if (productsSection) {
      const y =
        productsSection.getBoundingClientRect().top +
        window.scrollY -
        100;

      window.scrollTo({
        top: y,
        behavior: "smooth",
      });
    }
  }, [page]);

  return (
    <div
      id="products-section"
      className="mx-auto max-w-7xl px-4 py-10"
    >
      <h1 className="mb-8 text-3xl font-semibold text-darkText">
        Products
      </h1>

      {loading ? (
        <p className="text-gray-500">Loading products...</p>
      ) : error ? (
        <p className="text-red-500">{error}</p>
      ) : products.length === 0 ? (
        <p className="text-gray-500">No products available.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard
                key={product.product_id}
                product={product}
              />
            ))}
          </div>

          {pagination && pagination.total_pages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-4">
              <button
                onClick={() => setPage((currentPage) => currentPage - 1)}
                disabled={!pagination.has_previous || loading}
                className="rounded-md border px-4 py-2 hover:bg-gray-100 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
              >
                Previous
              </button>

              <span className="font-medium text-darkText">
                Page {pagination.current_page} of {pagination.total_pages}
              </span>

              <button
                onClick={() => setPage((currentPage) => currentPage + 1)}
                disabled={!pagination.has_next || loading}
                className="rounded-md border px-4 py-2 hover:bg-gray-100 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default Product;