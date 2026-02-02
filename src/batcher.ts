import { Batch, Product } from "./types";

// TODO: Implement real functionality
export function createBatcher(onFlush: (batch: Batch) => void) {
  // eslint-disable-next-line prefer-const
  let batch: Batch = [];
  return {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    addProduct(product: Product): void {},
    flush(): void {
      onFlush(batch);
    },
  };
}
