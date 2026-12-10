
import { useEffect, useState } from "react";
import { config } from "../../../config";
import { type ProductProps, type CategoryProps } from "../../../type";
import ProductCard from "../products/ProductCard";

const ProductManagement = () => {
  const [products, setProducts] = useState<ProductProps[]>([]);
  const [categories, setCategories] = useState<CategoryProps[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<ProductProps | undefined>(undefined);
  const [showModal, setShowModal] = useState(false);

  // Retrieve products
  const fetchProducts = async () => {
    try {
      const response = await fetch(
        `${config.baseUrl}/product?page=1&per_page=100`
      );

      if (!response.ok) {
        throw new Error("Failed to fetch products");
      }

      const data = await response.json();

      const allProducts: ProductProps[] = Array.isArray(data)
        ? data
        : data.products || [];

      setProducts(allProducts);
    } catch (err) {
      console.error("Failed to fetch products", err);
      setProducts([]);
    }
  };

  // Retrieve categories
  const fetchCategories = async () => {
    try {
      const response = await fetch(`${config.baseUrl}/category`);

      if (!response.ok) {
        throw new Error("Failed to fetch categories");
      }

      const data = await response.json();
      setCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to fetch categories", err);
      setCategories([]);
    }
  };

  // Delete product
  const handleDelete = async (id: number) => {
    const token = localStorage.getItem("access_token");

    if (!window.confirm("Delete this product?")) return;

    try {
      const response = await fetch(`${config.baseUrl}/product/${id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error("Failed to delete product");
      }

      fetchProducts();
    } catch (err) {
      console.error("Failed to delete product", err);
    }
  };

  // Search & Filter state
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");

  // Filter products
  const filteredProducts = products.filter((product) => {
    const searchTerm = search.toLowerCase();

    const matchesSearch =
      product.name.toLowerCase().includes(searchTerm) ||
      (product.description &&
        product.description.toLowerCase().includes(searchTerm)) ||
      (product.brand &&
        product.brand.toLowerCase().includes(searchTerm)) ||
      product.product_id.toString().includes(searchTerm);

    const matchesCategory =
      category === "" ||
      product.category_id?.toString() === category;

    return matchesSearch && matchesCategory;
  });

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, []);

  // Helper to strip HTML tags for safe table preview
  const getPlainTextPreview = (htmlString: string, maxLength = 60) => {
    if (!htmlString) return "No description";

    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = htmlString;

    const text = tempDiv.textContent || tempDiv.innerText || "";

    return text.length > maxLength
      ? text.substring(0, maxLength) + "..."
      : text;
  };

  return (
    <div className="p-5">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Product Management</h1>

        <button
          onClick={() => {
            setSelectedProduct(undefined);
            setShowModal(true);
          }}
          className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded shadow transition"
        >
          Add Product
        </button>
      </div>

      {/* Modal for Add / Edit Product */}
      {showModal && (
        <ProductCard
          product={selectedProduct}
          categories={categories}
          onClose={() => setShowModal(false)}
          onSaved={() => {
            fetchProducts();
            setShowModal(false);
          }}
        />
      )}

      {/* Search and Category Filters */}
      <div className="flex gap-3 mb-4 flex-wrap">
        <input
          type="text"
          placeholder="Search products, brand, description..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border border-gray-300 rounded p-2 w-72 focus:outline-none focus:ring-2 focus:ring-blue-400"
        />

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="border border-gray-300 rounded p-2 focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          <option value="">All Categories</option>

          {categories.map((cat) => (
            <option key={cat.category_id} value={cat.category_id}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      {/* Product Table */}
      <div className="overflow-x-auto shadow border border-gray-300 rounded">
        <table className="w-full border-collapse bg-white text-left text-sm text-gray-500">
          <thead className="bg-gray-200 text-gray-700">
            <tr>
              <th className="border p-3">ID</th>
              <th className="border p-3">Image</th>
              <th className="border p-3">Name</th>
              <th className="border p-3">Brand</th>
              <th className="border p-3">Description</th>
              <th className="border p-3">Price</th>
              <th className="border p-3">Category</th>
              <th className="border p-3">Stock</th>
              <th className="border p-3 text-center">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-200">
            {filteredProducts.length > 0 ? (
              filteredProducts.map((product) => (
                <tr
                  key={product.product_id}
                  className="hover:bg-gray-50"
                >
                  <td className="border p-3 font-medium text-gray-900">
                    {product.product_id}
                  </td>

                  <td className="border p-3">
                    <img
                      src={
                        product.image_url ||
                        "https://via.placeholder.com/150"
                      }
                      alt={product.name}
                      className="w-16 h-16 object-contain rounded border bg-gray-50"
                    />
                  </td>

                  <td className="border p-3 font-semibold text-gray-800">
                    {product.name}
                  </td>

                  <td className="border p-3">
                    <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-xs font-medium">
                      {product.brand && product.brand.trim() !== ""
                        ? product.brand
                        : "Generic"}
                    </span>
                  </td>

                  <td
                    className="border p-3 max-w-xs truncate"
                    title={product.description}
                  >
                    {getPlainTextPreview(product.description)}
                  </td>

                  <td className="border p-3 font-medium text-gray-900">
                    R{Number(product.price || 0).toFixed(2)}
                  </td>

                  <td className="border p-3">
                    {product.category?.name || "Uncategorized"}
                  </td>

                  <td className="border p-3">
                    {product.quantity}
                  </td>

                  <td className="border p-3 text-center">
                    <button
                      onClick={() => {
                        setSelectedProduct(product);
                        setShowModal(true);
                      }}
                      className="text-blue-600 hover:text-blue-800 font-medium mr-3"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => handleDelete(product.product_id)}
                      className="text-red-600 hover:text-red-800 font-medium"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={9}
                  className="text-center p-6 text-gray-400"
                >
                  No products found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ProductManagement;