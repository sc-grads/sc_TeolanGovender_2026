
import { useNavigate } from "react-router-dom";
import DOMPurify from "dompurify";
import { type ProductProps } from "../../../type";
import AddToCartBtn from "../cart/AddToCartBtn";

const QuantityMessage = (quantity: number) => {
  if (quantity < 10 && quantity > 0) {
    return (
      <p className="text-red-600 text-sm">
        Grab one before it's gone. Only {quantity} left
      </p>
    );
  }
  return null;
};

const OutofStockMessage = (quantity: number) => {
  if (quantity === 0) {
    return <p className="text-red-600 text-sm">You're out of luck</p>;
  }
  return null;
};

interface ProductCardProps {
  product: ProductProps;
}

const ProductCard = ({ product }: ProductCardProps) => {
  const navigate = useNavigate();

  const handleProductClick = () => {
    navigate(`/product/${product.product_id}`);
  };

  // Sanitise product description before rendering HTML
  const sanitizedDescription = product.description
    ? DOMPurify.sanitize(product.description)
    : "";

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col h-full">

      <div
        onClick={handleProductClick}
        className="cursor-pointer"
      >
        <img
          src={product.image_url}
          alt={product.name}
          className="w-full h-56 object-contain"
        />

        <div className="p-4">
          <h2 className="text-lg font-semibold text-darkText line-clamp-1 h-7">
            {product.name}
          </h2>

          <div className="relative group mt-2 min-h-[2.5rem]">
            <div
              className="text-gray-500 text-sm line-clamp-2 prose prose-sm max-w-none prose-headings:text-gray-600 prose-headings:text-sm prose-headings:font-semibold prose-p:text-gray-500 prose-p:text-sm prose-p:my-1 prose-ul:list-disc prose-ol:list-decimal"
              dangerouslySetInnerHTML={{ __html: sanitizedDescription }}
            />

            {product.description && product.description.length > 80 && (
              <div className="absolute top-0 left-0 w-full max-h-64 overflow-y-auto p-3 bg-white border border-gray-200 shadow-xl rounded-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-all duration-200 z-20 text-sm text-gray-700 prose prose-sm max-w-none prose-headings:font-semibold prose-p:my-2 prose-ul:list-disc prose-ol:list-decimal">
                <div
                  dangerouslySetInnerHTML={{ __html: sanitizedDescription }}
                />
              </div>
            )}
          </div>

          <p className="text-xl font-bold text-darkText mt-4">
            R {Number(product.price).toFixed(2)}
          </p>

          <div className="mt-2 min-h-[1.25rem]">
            {QuantityMessage(product.quantity)}
            {OutofStockMessage(product.quantity)}
          </div>
        </div>
      </div>

      <div className="mt-auto p-4 pt-0">
        <AddToCartBtn product={product} />
      </div>

    </div>
  );
};

export default ProductCard;