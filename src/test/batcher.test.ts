import { createBatcher } from "../batcher";
import { Product } from "../types";

// Each test product serializes to exactly 40 bytes: {"id":"N","title":"T","description":"D"}
// With FIVE_MB=150, a batch of 3 fits (124 < 150) and the 4th triggers auto-flush.
jest.mock("../constants", () => ({
  ...jest.requireActual("../constants"),
  FIVE_MB: 150,
}));

function product(n: number): Product {
  return { id: String(n), title: "T", description: "D" };
}

describe("createBatcher", () => {
  it("accumulates products and delivers them on flush", () => {
    const onFlush = jest.fn();
    const batcher = createBatcher(onFlush);

    batcher.addProduct(product(1));
    batcher.addProduct(product(2));
    expect(onFlush).not.toHaveBeenCalled();

    batcher.flush();
    expect(onFlush).toHaveBeenCalledTimes(1);
    expect(onFlush).toHaveBeenCalledWith([product(1), product(2)]);
  });

  it("resets after flush so the next flush starts empty", () => {
    const onFlush = jest.fn();
    const batcher = createBatcher(onFlush);

    batcher.addProduct(product(1));
    batcher.flush();

    batcher.addProduct(product(2));
    batcher.flush();

    expect(onFlush).toHaveBeenNthCalledWith(1, [product(1)]);
    expect(onFlush).toHaveBeenNthCalledWith(2, [product(2)]);
  });

  it("calls onFlush with an empty array when flushed with no products", () => {
    const onFlush = jest.fn();
    const batcher = createBatcher(onFlush);

    batcher.flush();
    expect(onFlush).toHaveBeenCalledWith([]);
  });

  it("does not auto-flush while the batch is under the size limit", () => {
    const onFlush = jest.fn();
    const batcher = createBatcher(onFlush);

    batcher.addProduct(product(1));
    batcher.addProduct(product(2));
    batcher.addProduct(product(3));

    expect(onFlush).not.toHaveBeenCalled();
  });

  it("auto-flushes the current batch when adding a product would exceed the limit", () => {
    const onFlush = jest.fn();
    const batcher = createBatcher(onFlush);

    batcher.addProduct(product(1));
    batcher.addProduct(product(2));
    batcher.addProduct(product(3));
    batcher.addProduct(product(4));

    expect(onFlush).toHaveBeenCalledTimes(1);
    expect(onFlush).toHaveBeenCalledWith([product(1), product(2), product(3)]);
  });

  it("places the overflowing product into the next batch", () => {
    const onFlush = jest.fn();
    const batcher = createBatcher(onFlush);

    batcher.addProduct(product(1));
    batcher.addProduct(product(2));
    batcher.addProduct(product(3));
    batcher.addProduct(product(4));

    batcher.flush();
    expect(onFlush).toHaveBeenNthCalledWith(2, [product(4)]);
  });

  it("triggers multiple auto-flushes across many products", () => {
    const onFlush = jest.fn();
    const batcher = createBatcher(onFlush);

    for (let i = 1; i <= 7; i++) {
      batcher.addProduct(product(i));
    }

    expect(onFlush).toHaveBeenCalledTimes(2);
    expect(onFlush).toHaveBeenNthCalledWith(1, [
      product(1),
      product(2),
      product(3),
    ]);
    expect(onFlush).toHaveBeenNthCalledWith(2, [
      product(4),
      product(5),
      product(6),
    ]);

    batcher.flush();
    expect(onFlush).toHaveBeenNthCalledWith(3, [product(7)]);
  });

  it("preserves insertion order within each batch", () => {
    const onFlush = jest.fn();
    const batcher = createBatcher(onFlush);

    batcher.addProduct(product(3));
    batcher.addProduct(product(1));
    batcher.addProduct(product(2));
    batcher.flush();

    expect(onFlush).toHaveBeenCalledWith([product(3), product(1), product(2)]);
  });
});
