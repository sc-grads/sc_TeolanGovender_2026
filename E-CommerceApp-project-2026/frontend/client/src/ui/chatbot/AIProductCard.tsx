
import { useNavigate } from "react-router-dom";
import { type ProductProps } from "../../../type";

interface AIProductCardProps {
  product: ProductProps;
}

const AIProductCard = ({ product }: AIProductCardProps) => {
  const navigate = useNavigate();

  return (
    <div
      onClick={() => navigate(`/product/${product.product_id}`)}
      className="flex w-64 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition hover:shadow-md"
    >
      <img
        src={product.image_url}
        alt={product.name}
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
        className="h-28 w-24 shrink-0 bg-white object-contain p-2"
      />

      <div className="flex min-w-0 flex-1 flex-col justify-center p-3">
        <h3 className="line-clamp-1 text-sm font-semibold text-darkText">
          {product.name}
        </h3>

        <p className="mt-1 line-clamp-2 text-xs text-gray-500">
          {product.description || "No description available."}
        </p>

        <p className="mt-2 text-sm font-bold text-darkText">
          R {Number(product.price).toLocaleString("en-ZA", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </p>

        {/*{product.quantity === 0 ? (
          <span className="mt-1 text-xs text-red-600">Out of stock</span>
        ) : product.quantity < 10 ? (
          <span className="mt-1 text-xs text-orange-600">
            Only {product.quantity} left
          </span>
        ) : null}*/}
      </div>
    </div>
  );
};

export default AIProductCard;