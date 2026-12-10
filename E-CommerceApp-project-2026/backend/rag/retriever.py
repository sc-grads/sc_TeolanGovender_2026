import re
from models.product import ProductModel


# Words that describe the request rather than the product, including sorting and price terms.
STOP_WORDS = {
    "a", "an", "the", "i", "me", "you", "your",
    "we", "our", "do", "does", "is", "are", "have",
    "has", "any", "some", "show", "find", "get",
    "looking", "for", "please", "want", "need",
    "recommend", "recommendation", "best", "good",
    "cheap", "cheapest", "expensive", "highest", "lowest", "priced",
    "most", "least", "above", "over", "more", "than",
    "available", "sell", "selling", "buy",
    "what", "which", "can", "could", "would",
    "with", "and", "or", "in", "on", "of", "to",
    "there", "currently", "much", "price", "cost",
    "under", "below", "less", "up", "between", "around", "about",
    "catalogue", "catalog", "range", "selection",
    "collection", "list", "variety", "options",
    "option", "type", "types", "different",
    "all", "everything", "item", "items",
    "got", "stock", "only", "product", "products"
}


# Product types and the words customers might use for them.
PRODUCT_TYPE_ALIASES = {
    "phones": {
        "phone", "phones", "iphone", "iphones", "smartphone", "smartphones", "mobile", "mobiles"
    },
    "consoles": {
        "console", "consoles"
    },
    "controllers": {
        "controller", "controllers", "gamepad", "gamepads"
    },
    "laptops": {
        "laptop", "laptops", "notebook", "notebooks"
    },
    "monitors": {
        "monitor", "monitors", "display", "displays"
    },
    "keyboards": {
        "keyboard", "keyboards"
    },
    "mice": {
        "mouse", "mice"
    },
    "headphones": {
        "headphone", "headphones", "earphone",
        "earphones", "earbud", "earbuds"
    },
    "speakers": {
        "speaker", "speakers"
    },
    "cables": {
        "cable", "cables", "adapter", "adapters"
    },
    "cameras": {
        "camera", "cameras"
    },
    "power_banks": {
        "powerbank", "powerbanks"
    },
    "air_fryers": {
        "airfryer", "airfryers", "fryer", "fryers"
    },
    "fridges": {
        "fridge", "fridges", "refrigerator", "refrigerators"
    }
}


# Recognized brands and product families kept separate from product types
KNOWN_BRANDS = {
    "samsung", "apple", "sony", "microsoft", "xbox", "playstation", 
    "nintendo", "logitech", "razer", "corsair", "dell", "hp", "asus", "msi", "xiaomi"
}


def normalize_token(token):
    """Normalize common plural forms."""
    if token.endswith("ies") and len(token) > 4:
        return token[:-3] + "y"
    if token.endswith("s") and not token.endswith("ss") and len(token) > 3:
        return token[:-1]
    return token


def tokenize(text):
    """Convert text into normalized searchable tokens."""
    words = re.findall(r"[a-zA-Z0-9]+", (text or "").lower())
    return {
        normalize_token(word)
        for word in words
        if len(word) > 1 or word in {"x", "s"}
    }


def extract_keywords(query, query_intent=None):
    """
    Extract meaningful search terms from a customer query, 
    safely avoiding the removal of product model numbers while 
    stripping stop words, sorting terms, and extracted price phrases.
    """
    cleaned_query = (query or "").lower()

    if query_intent and query_intent.get("raw_price_substrings"):
        for sub in query_intent["raw_price_substrings"]:
            cleaned_query = cleaned_query.replace(sub, "")

    return {
        normalize_token(word)
        for word in re.findall(r"[a-zA-Z0-9]+", cleaned_query)
        if word not in STOP_WORDS and len(word) > 1
    }


def get_product_types(query_tokens):
    """Identify all product types requested by the customer (supports multiple)."""
    found_types = []
    for product_type, aliases in PRODUCT_TYPE_ALIASES.items():
        normalized_aliases = {
            normalize_token(alias)
            for alias in aliases
        }
        if query_tokens.intersection(normalized_aliases):
            found_types.append(product_type)
            
    if {"power", "bank"}.issubset(query_tokens):
        if "power_banks" not in found_types:
            found_types.append("power_banks")
            
    return found_types


def extract_brands(query_lower):
    """Deterministically extract all unique brands mentioned in the query."""
    words = set(re.findall(r"[a-zA-Z0-9]+", query_lower))
    found_brands = words.intersection(KNOWN_BRANDS)
    return sorted(list(found_brands))


def parse_query_intent(query):
    """
    Parse structured intent from a customer query cleanly, handling:
    - product_types (list)
    - brands (list)
    - min_price / max_price with explicit operators
    - sort_by / sort_order
    - in_stock_only
    """
    query_lower = (query or "").lower()

    def parse_currency_value(val_str):
        if not val_str:
            return None
        cleaned = re.sub(r"^(?:zar|r)\s*", "", val_str.strip().lower())
        cleaned = re.sub(r"\s+", "", cleaned).replace(",", "")
        multiplier = 1.0
        if cleaned.endswith("k"):
            multiplier = 1000.0
            cleaned = cleaned[:-1]
        try:
            return float(cleaned) * multiplier
        except ValueError:
            return None

    raw_price_substrings = []
    min_price = None
    max_price = None
    price_operator = None

    between_match = re.search(r"between\s*((?:zar|r)?\s*[\d\s,]+(?:\.\d+)?k?)\s*and\s*((?:zar|r)?\s*[\d\s,]+(?:\.\d+)?k?)", query_lower)
    if between_match:
        raw_price_substrings.append(between_match.group(0))
        min_price = parse_currency_value(between_match.group(1))
        max_price = parse_currency_value(between_match.group(2))
        price_operator = "between"
    else:
        up_to_match = re.search(r"up to\s*((?:zar|r)?\s*[\d\s,]+(?:\.\d+)?k?)", query_lower)
        if up_to_match:
            raw_price_substrings.append(up_to_match.group(0))
            max_price = parse_currency_value(up_to_match.group(1))
            price_operator = "up_to"
        else:
            under_match = re.search(r"(?:under|below|less than)\s*((?:zar|r)?\s*[\d\s,]+(?:\.\d+)?k?)", query_lower)
            if under_match:
                raw_price_substrings.append(under_match.group(0))
                max_price = parse_currency_value(under_match.group(1))
                price_operator = "under"
            else:
                above_match = re.search(r"(?:above|over|more than)\s*((?:zar|r)?\s*[\d\s,]+(?:\.\d+)?k?)", query_lower)
                if above_match:
                    raw_price_substrings.append(above_match.group(0))
                    min_price = parse_currency_value(above_match.group(1))
                    price_operator = "above"

    temp_intent = {"raw_price_substrings": raw_price_substrings}
    query_tokens = extract_keywords(query, temp_intent)

    intent = {
        "product_types": get_product_types(query_tokens),
        "brands": extract_brands(query_lower),
        "min_price": min_price,
        "max_price": max_price,
        "price_operator": price_operator,
        "sort_by": None,
        "sort_order": None,
        "in_stock_only": False,
        "raw_price_substrings": raw_price_substrings
    }

    if any(term in query_lower for term in ["cheapest", "cheap", "lowest price", "lowest-priced", "least expensive", "cheapest first"]):
        intent["sort_by"] = "price"
        intent["sort_order"] = "ascending"
    elif any(term in query_lower for term in ["most expensive", "highest price", "highest-priced", "most expensive first"]):
        intent["sort_by"] = "price"
        intent["sort_order"] = "descending"

    if any(term in query_lower for term in ["in stock", "available", "available now"]):
        intent["in_stock_only"] = True

    return intent


def matches_product_type(product, product_type):
    """
    Check product types securely using category and product name as primary indicators,
    falling back to descriptions only where safe to prevent false positives.
    """
    name = (product.name or "").lower()
    description = (product.description or "").lower()
    category_name = (product.category.name or "").lower() if product.category else ""
    
    name_tokens = tokenize(name)
    category_tokens = tokenize(category_name)
    description_tokens = tokenize(description)

    if product_type == "phones":
        return (
            category_name in {"phones", "smartphones", "phone"}
            or bool(name_tokens.intersection({"phone", "iphone", "smartphone", "mobile"}))
            or "phone" in category_name
        )

    if product_type == "consoles":
        if any(term in name for term in ["controller", "gamepad"]) or bool(name_tokens.intersection({"controller", "gamepad"})):
            return False
        return (
            "console" in name
            or "playstation" in name
            or "switch" in name
            or "console" in category_name
            or bool(re.search(r"\bxbox\s+series\s+[xs]\b", name))
        )

    if product_type == "controllers":
        return bool(name_tokens.intersection({"controller", "controllers", "gamepad", "gamepads"})) or "controller" in name

    if product_type == "laptops":
        return bool(name_tokens.intersection({"laptop", "notebook"})) or "laptop" in category_name

    if product_type == "monitors":
        return bool(name_tokens.intersection({"monitor", "display"})) or "monitor" in category_name

    if product_type == "keyboards":
        return "keyboard" in name or "keyboard" in category_name

    if product_type == "mice":
        return bool(name_tokens.intersection({"mouse", "mice"}))

    if product_type == "headphones":
        return bool(name_tokens.intersection({"headphone", "earphone", "earbud"})) or "sound" in category_name and bool(name_tokens.intersection({"headphone", "earphone", "earbud"}))

    if product_type == "speakers":
        return "speaker" in name

    if product_type == "cables":
        return bool(name_tokens.intersection({"cable", "adapter"})) or "cables" in category_name

    if product_type == "cameras":
        return "camera" in name

    if product_type == "power_banks":
        return "powerbank" in name or ("power" in name and "bank" in name) or "power bank" in name or "power banks" in name

    if product_type == "air_fryers":
        return "airfryer" in name or ("air" in name and "fryer" in name)

    if product_type == "fridges":
        return bool(name_tokens.intersection({"fridge", "refrigerator"}))

    fallback_tokens = name_tokens | category_tokens | description_tokens
    if product_type in PRODUCT_TYPE_ALIASES:
        normalized_aliases = {normalize_token(a) for a in PRODUCT_TYPE_ALIASES[product_type]}
        if fallback_tokens.intersection(normalized_aliases):
            return True

    return False


def get_category_match(query, categories, intent):
    """
    Identify an exact category requested by the customer using token-based 
    matching to prevent substring errors.
    """
    query_tokens = extract_keywords(query, intent)
    
    for category in categories:
        cat_tokens = tokenize(category.name)
        if cat_tokens and cat_tokens.issubset(query_tokens):
            return category.name
            
    return None


def product_to_dict(product):
    """Convert a database product into the existing API structure."""
    return {
        "product_id": product.product_id,
        "name": product.name,
        "brand": product.brand or "Generic",
        "description": product.description,
        "price": float(product.price),
        "quantity": product.quantity,
        "category": (
            product.category.name
            if product.category
            else "Uncategorized"
        ),
        "image_url": product.image_url
    }


def retrieve_products(query, limit=10):
    """
    Retrieve products directly from SQL Server with robust structured intent,
    deterministic brand handling, strict price operator evaluation, and stable sorting.
    """
    # [TEMPORARY DEBUGGING] Log incoming query and execution entry
    print(f"[DEBUG retrieve_products] Called with query='{query}', limit={limit}")

    if not query or not query.strip():
        print("[DEBUG retrieve_products] Empty query received. Returning [].")
        return []

    if limit <= 0:
        return []

    intent = parse_query_intent(query)
    print(f"[DEBUG retrieve_products] Parsed intent: {intent}")

    products = ProductModel.query.order_by(
        ProductModel.product_id
    ).all()

    print(f"[DEBUG retrieve_products] Total products loaded from DB: {len(products)}")

    if not products:
        return []

    categories = {
        product.category.category_id: product.category
        for product in products
        if product.category is not None
    }

    category_name = get_category_match(
        query,
        list(categories.values()),
        intent
    )

    matches = []

    if intent["product_types"]:
        type_matches = []
        for p_type in intent["product_types"]:
            type_matches.extend([
                p for p in products
                if matches_product_type(p, p_type) and p not in type_matches
            ])
        matches = type_matches

        if intent["brands"]:
            matches = [
                p for p in matches
                if any(
                    brand in (p.brand or "").lower() or brand in (p.name or "").lower()
                    for brand in intent["brands"]
                )
            ]
    elif category_name:
        matches = [
            p for p in products
            if p.category and p.category.name.lower() == category_name.lower()
        ]
        if intent["brands"]:
            matches = [
                p for p in matches
                if any(
                    brand in (p.brand or "").lower() or brand in (p.name or "").lower()
                    for brand in intent["brands"]
                )
            ]
    elif intent["brands"]:
        # Brand-focused search when no specific product type or category is requested
        matches = [
            p for p in products
            if any(
                brand in (p.brand or "").lower() or brand in (p.name or "").lower()
                for brand in intent["brands"]
            )
        ]
    else:
        keywords = extract_keywords(query, intent)
        if keywords:
            for product in products:
                searchable_tokens = (
                    tokenize(product.name)
                    | tokenize(product.description)
                    | tokenize(product.brand or "")
                )
                if keywords.issubset(searchable_tokens):
                    matches.append(product)

    print(f"[DEBUG retrieve_products] Matches after initial intent filtering: {len(matches)}")

    filtered_matches = []
    for product in matches:
        price = float(product.price)
        op = intent["price_operator"]

        if op == "under" and intent["max_price"] is not None:
            if price >= intent["max_price"]:
                continue
        elif op == "up_to" and intent["max_price"] is not None:
            if price > intent["max_price"]:
                continue
        elif op == "above" and intent["min_price"] is not None:
            if price <= intent["min_price"]:
                continue
        elif op == "between":
            if intent["min_price"] is not None and price < intent["min_price"]:
                continue
            if intent["max_price"] is not None and price > intent["max_price"]:
                continue
        else:
            if intent["max_price"] is not None and price > intent["max_price"]:
                continue

        if intent["in_stock_only"]:
            if product.quantity is None or product.quantity <= 0:
                continue

        filtered_matches.append(product)

    print(f"[DEBUG retrieve_products] Matches after price/stock filtering: {len(filtered_matches)}")

    sort_by = intent["sort_by"]
    sort_order = intent["sort_order"]

    if sort_by == "price":
        reverse_sort = (sort_order == "descending")
        filtered_matches.sort(key=lambda p: p.product_id)
        filtered_matches.sort(key=lambda p: float(p.price), reverse=reverse_sort)
    else:
        filtered_matches.sort(key=lambda p: p.product_id)

    final_results = [
        product_to_dict(product)
        for product in filtered_matches[:limit]
    ]
    print(f"[DEBUG retrieve_products] Returning {len(final_results)} products: {[p['name'] for p in final_results]}")
    return final_results