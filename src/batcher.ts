import { COMMA_SIZE, EMPTY_ARRAY_SIZE, FIVE_MB } from "./constants";
import { Batch, Product } from "./types";

export function createBatcher(onFlush: (batch: Batch) => void) {
  let batch: Batch = [];
  let batchSize = EMPTY_ARRAY_SIZE;

  const resetBatch = () => {
    batch = [];
    batchSize = EMPTY_ARRAY_SIZE;
  };

  return {
    addProduct(product: Product): void {
      const productSize = Buffer.byteLength(JSON.stringify(product), "utf-8");
      const newBatchSize =
        batchSize + (batch.length > 0 ? COMMA_SIZE : 0) + productSize;
      if (newBatchSize > FIVE_MB && batch.length > 0) {
        onFlush(batch);
        resetBatch();
      }
      batchSize += (batch.length > 0 ? COMMA_SIZE : 0) + productSize;
      batch.push(product);
    },
    flush(): void {
      onFlush(batch);
      resetBatch();
    },
  };
}
