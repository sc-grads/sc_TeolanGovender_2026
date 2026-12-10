import { useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import { config } from "../../../config";
import { type ProductProps, type CategoryProps } from "../../../type";

interface ProductCardProps {
  product?: ProductProps;
  categories: CategoryProps[];
  onClose: () => void;
  onSaved: () => void;
}

const ProductCard = ({
  product,
  categories,
  onClose,
  onSaved,
}: ProductCardProps) => {
  const [name, setName] = useState(product?.name || "");
  
  // Brand handling: default to "Generic" if null, missing, or empty
  const initialBrand =
    product?.brand && product.brand.trim() !== "" ? product.brand : "Generic";
  const [brand, setBrand] = useState(initialBrand);

  const [price, setPrice] = useState(product?.price?.toString() || "");
  const [quantity, setQuantity] = useState(product?.quantity?.toString() || "");
  const [imageUrl, setImageUrl] = useState(product?.image_url || "");
  const [categoryId, setCategoryId] = useState(
    product?.category_id?.toString() || ""
  );

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // TipTap Rich-Text Editor setup
  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: "text-blue-600 underline cursor-pointer",
        },
      }),
    ],
    content: product?.description || "",
    editorProps: {
      attributes: {
        class:
          "prose prose-sm max-w-none p-3 min-h-[140px] focus:outline-none bg-white",
      },
    },
  });

  const uploadImage = async (file: File) => {
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", "techtraders");

    setUploading(true);
    setError("");

    try {
      const response = await fetch(
        "https://api.cloudinary.com/v1_1/dhwla7huw/image/upload",
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await response.json();
      if (data.secure_url) {
        setImageUrl(data.secure_url);
      } else {
        throw new Error("Image upload failed");
      }
    } catch (err) {
      setError("Failed to upload image. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleLinkInsertion = () => {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href;
    const url = window.prompt("URL", previousUrl);

    if (url === null) {
      return;
    }

    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }

    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // Required field validations
    if (!name.trim() || !price || !quantity || !categoryId) {
      setError("Please fill in all required fields (Name, Price, Quantity, Category).");
      return;
    }

    const token = localStorage.getItem("access_token");
    const finalBrand = !brand || brand.trim() === "" ? "Generic" : brand.trim();
    const descriptionHtml = editor ? editor.getHTML() : "";

    const productData = {
      name: name.trim(),
      brand: finalBrand,
      description: descriptionHtml,
      price: Number(price),
      image_url: imageUrl,
      quantity: Number(quantity),
      category_id: Number(categoryId),
    };

    setSaving(true);

    try {
      const response = await fetch(
        product
          ? `${config.baseUrl}/product/${product.product_id}`
          : `${config.baseUrl}/product`,
        {
          method: product ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(productData),
        }
      );

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || "Failed to save product.");
      }

      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || "An error occurred while saving the product.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50">
          <h2 className="text-xl font-bold text-gray-800">
            {product ? "Edit Product" : "Add Product"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl font-bold leading-none p-1"
          >
            &times;
          </button>
        </div>

        {/* Modal Body / Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded text-sm">
              {error}
            </div>
          )}

          {/* Product Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Product Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Wireless Gaming Mouse"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="border border-gray-300 rounded p-2.5 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm"
              required
            />
          </div>

          {/* Brand Field */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Brand <span className="text-xs text-gray-400">(Defaults to "Generic")</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Logitech, Samsung, Generic"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="border border-gray-300 rounded p-2.5 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm"
            />
          </div>

          {/* Price & Quantity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Price (R) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="border border-gray-300 rounded p-2.5 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Quantity <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                placeholder="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="border border-gray-300 rounded p-2.5 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm"
                required
              />
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Category <span className="text-red-500">*</span>
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="border border-gray-300 rounded p-2.5 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm bg-white"
              required
            >
              <option value="">Select Category</option>
              {categories.map((category) => (
                <option key={category.category_id} value={category.category_id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          {/* TipTap Rich-Text Description Editor */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <div className="border border-gray-300 rounded-lg overflow-hidden bg-white shadow-sm">
              {editor && (
                <div className="bg-gray-100 border-b border-gray-300 p-2 flex flex-wrap gap-1 items-center">
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().toggleBold().run()}
                    className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                      editor.isActive("bold")
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 hover:bg-gray-50 border-gray-300"
                    }`}
                  >
                    Bold
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                    className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                      editor.isActive("italic")
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 hover:bg-gray-50 border-gray-300"
                    }`}
                  >
                    Italic
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      editor.chain().focus().toggleHeading({ level: 2 }).run()
                    }
                    className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                      editor.isActive("heading", { level: 2 })
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 hover:bg-gray-50 border-gray-300"
                    }`}
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      editor.chain().focus().toggleHeading({ level: 3 }).run()
                    }
                    className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                      editor.isActive("heading", { level: 3 })
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 hover:bg-gray-50 border-gray-300"
                    }`}
                  >
                    H3
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().toggleBulletList().run()}
                    className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                      editor.isActive("bulletList")
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 hover:bg-gray-50 border-gray-300"
                    }`}
                  >
                    Bullet List
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().toggleOrderedList().run()}
                    className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                      editor.isActive("orderedList")
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 hover:bg-gray-50 border-gray-300"
                    }`}
                  >
                    Numbered List
                  </button>
                  <button
                    type="button"
                    onClick={handleLinkInsertion}
                    className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                      editor.isActive("link")
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 hover:bg-gray-50 border-gray-300"
                    }`}
                  >
                    Link
                  </button>
                  <div className="h-4 w-[1px] bg-gray-300 mx-1" />
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().undo().run()}
                    disabled={!editor.can().undo()}
                    className="px-2.5 py-1 text-xs font-semibold rounded border bg-white text-gray-700 hover:bg-gray-50 border-gray-300 disabled:opacity-40"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().redo().run()}
                    disabled={!editor.can().redo()}
                    className="px-2.5 py-1 text-xs font-semibold rounded border bg-white text-gray-700 hover:bg-gray-50 border-gray-300 disabled:opacity-40"
                  >
                    Redo
                  </button>
                </div>
              )}
              <EditorContent editor={editor} />
            </div>
          </div>

          {/* Image Upload */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Product Image
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  uploadImage(e.target.files[0]);
                }
              }}
              className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer mb-2"
            />
            {uploading && <p className="text-sm text-blue-600 mb-2">Uploading image...</p>}
            {imageUrl && (
              <img
                src={imageUrl}
                alt="Product Preview"
                className="w-32 h-32 object-contain border rounded-md p-1 bg-gray-50 mb-2"
              />
            )}
          </div>

          {/* Modal Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md text-sm font-medium transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || saving}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium shadow transition disabled:opacity-50"
            >
              {saving ? "Saving..." : product ? "Update Product" : "Add Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProductCard;