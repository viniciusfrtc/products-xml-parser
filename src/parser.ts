import sax from "sax";
import { Product } from "./types";
import { ITEM_TAG, MAX_LENGTH, TAG_TO_PROPERTY } from "./constants";

const isProductValid = (product: Partial<Product>): product is Product => {
  return (
    !!product.id &&
    !!product.title &&
    !!product.description &&
    product.id.length <= MAX_LENGTH.id &&
    product.title.length <= MAX_LENGTH.title &&
    product.description.length <= MAX_LENGTH.description
  );
};

export function createParser(
  processProduct: (product: Product) => void,
  endParsing: () => void,
): sax.SAXParser {
  const parser = sax.parser(true);

  let currentProduct: Partial<Product> = {};
  let currentTag = "";
  let innerText = "";
  let isParsingItem = false;

  parser.onopentag = (node) => {
    currentTag = node.name;
    innerText = "";
    if (node.name === ITEM_TAG) {
      isParsingItem = true;
      currentProduct = {};
    }
  };

  parser.ontext = (text) => {
    if (isParsingItem) innerText += text;
  };

  parser.onclosetag = (name) => {
    const property = TAG_TO_PROPERTY[currentTag];
    const trimmedInnerText = innerText.trim();
    if (isParsingItem && trimmedInnerText && property) {
      currentProduct[property] = trimmedInnerText;
    }
    innerText = "";

    if (name !== ITEM_TAG) {
      return;
    }
    isParsingItem = false;

    if (isProductValid(currentProduct)) {
      processProduct({ ...currentProduct } as Product);
    } else {
      console.error(
        "Skipping product with invalid field length:",
        JSON.stringify(currentProduct),
      );
    }
  };

  parser.onerror = (err) => {
    console.error("Parse error:", err.message);
    parser.resume();
  };

  parser.onend = () => {
    endParsing();
  };

  return parser;
}
