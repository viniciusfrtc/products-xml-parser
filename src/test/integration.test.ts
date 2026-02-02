import { createReadStream } from "fs";
import { writeFileSync, unlinkSync } from "fs";
import path from "path";
import { createParser } from "../parser";
import { createBatcher } from "../batcher";
import { Product } from "../types";
import { FIVE_MB } from "../constants";

const FEED_PATH = path.resolve(__dirname, "../../example/feed.xml");

function wrapFeed(items: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>${items}</channel>
</rss>`;
}

interface ParseResult {
  batches: string[];
  products: Product[];
}

function parseFile(filePath: string): Promise<ParseResult> {
  return new Promise((resolve) => {
    const batches: string[] = [];
    const products: Product[] = [];

    const batcher = createBatcher((batch: Product[]) => {
      if (batch.length > 0) {
        const json = JSON.stringify(batch);
        batches.push(json);
        products.push(...batch);
      }
    });

    const parser = createParser(
      (item) => {
        batcher.addProduct(item);
      },
      () => {
        batcher.flush();
        resolve({ batches, products });
      },
    );

    const stream = createReadStream(filePath);
    stream.on("data", (chunk: Buffer) => parser.write(chunk.toString()));
    stream.on("end", () => parser.close());
  });
}

describe("integration tests", () => {
  describe("example feed.xml", () => {
    let result: ParseResult;

    beforeAll(async () => {
      result = await parseFile(FEED_PATH);
    });

    it("parses all 5 products", () => {
      expect(result.products).toHaveLength(5);
    });

    it("sends products in a single batch", () => {
      expect(result.batches).toHaveLength(1);
    });

    it("batch is valid JSON containing all products", () => {
      const batch = JSON.parse(result.batches[0]);
      expect(batch).toHaveLength(5);
      expect(batch[0]).toHaveProperty("id");
      expect(batch[0]).toHaveProperty("title");
      expect(batch[0]).toHaveProperty("description");
    });

    it("batch size is under the 5MB limit", () => {
      const batchSize = Buffer.byteLength(result.batches[0], "utf-8");
      expect(batchSize).toBeLessThan(FIVE_MB);
    });

    it("products maintain correct order from XML", () => {
      const ids = result.products.map((p) => p.id);
      expect(ids).toEqual([
        "4530607",
        "4532526",
        "4530405",
        "4530809",
        "4531112",
      ]);
    });

    it("all products have only id, title, and description", () => {
      for (const product of result.products) {
        expect(Object.keys(product).sort()).toEqual([
          "description",
          "id",
          "title",
        ]);
      }
    });
  });

  describe("batching behavior", () => {
    const tempFile = path.resolve(__dirname, "../../temp-test-feed.xml");

    afterEach(() => {
      try {
        unlinkSync(tempFile);
        // eslint-disable-next-line no-empty
      } catch {}
    });

    it("splits products across multiple batches when size exceeds 5MB", async () => {
      const largeProduct = (n: number) => `
        <item>
          <g:id>${n}</g:id>
          <title>Product ${n}</title>
          <description>${"x".repeat(5000)}</description>
        </item>
      `;

      const items = Array.from({ length: 1200 }, (_, i) =>
        largeProduct(i + 1),
      ).join("");
      writeFileSync(tempFile, wrapFeed(items));

      const result = await parseFile(tempFile);

      expect(result.batches.length).toBeGreaterThanOrEqual(2);
      expect(result.products).toHaveLength(1200);
    });

    it("each batch respects the 5MB size limit", async () => {
      const largeProduct = (n: number) => `
        <item>
          <g:id>${n}</g:id>
          <title>Product ${n}</title>
          <description>${"x".repeat(4000)}</description>
        </item>
      `;

      // Create enough products with 4KB descriptions to force multiple batches
      const items = Array.from({ length: 1500 }, (_, i) =>
        largeProduct(i + 1),
      ).join("");
      writeFileSync(tempFile, wrapFeed(items));

      const result = await parseFile(tempFile);

      for (const batch of result.batches) {
        const size = Buffer.byteLength(batch, "utf-8");
        expect(size).toBeLessThanOrEqual(FIVE_MB);
      }
    });

    it("preserves all products across multiple batches", async () => {
      const largeProduct = (n: number) => `
        <item>
          <g:id>${n}</g:id>
          <title>Product ${n}</title>
          <description>${"x".repeat(4000)}</description>
        </item>
      `;

      const count = 1500;
      const items = Array.from({ length: count }, (_, i) =>
        largeProduct(i + 1),
      ).join("");
      writeFileSync(tempFile, wrapFeed(items));

      const result = await parseFile(tempFile);

      expect(result.products).toHaveLength(count);
      expect(result.products[0].id).toBe("1");
      expect(result.products[count - 1].id).toBe(String(count));
    });
  });

  describe("field validation in full pipeline", () => {
    const tempFile = path.resolve(__dirname, "../../temp-test-feed.xml");
    let consoleErrorSpy: jest.SpyInstance;

    beforeEach(() => {
      consoleErrorSpy = jest.spyOn(console, "error").mockImplementation();
    });

    afterEach(() => {
      consoleErrorSpy.mockRestore();
      try {
        unlinkSync(tempFile);
      } catch {
        // Ignore
      }
    });

    it("skips products with oversized fields", async () => {
      const xml = wrapFeed(`
        <item>
          <g:id>${"x".repeat(100)}</g:id>
          <title>${"y".repeat(200)}</title>
          <description>${"z".repeat(6000)}</description>
        </item>
      `);
      writeFileSync(tempFile, xml);

      const result = await parseFile(tempFile);

      expect(result.products).toHaveLength(0);
      expect(result.batches).toHaveLength(0);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Skipping product with invalid field length:",
        expect.any(String),
      );
    });

    it("processes valid products and skips invalid ones", async () => {
      const xml = wrapFeed(`
        <item>
          <g:id>1</g:id>
          <title>Valid Product</title>
          <description>Good description</description>
        </item>
        <item>
          <g:id>${"x".repeat(100)}</g:id>
          <title>Invalid</title>
          <description>Too long ID</description>
        </item>
        <item>
          <g:id>3</g:id>
          <title>Another Valid</title>
          <description>Also good</description>
        </item>
      `);
      writeFileSync(tempFile, xml);

      const result = await parseFile(tempFile);

      expect(result.products).toHaveLength(2);
      expect(result.products[0].id).toBe("1");
      expect(result.products[1].id).toBe("3");
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe("edge cases", () => {
    const tempFile = path.resolve(__dirname, "../../temp-test-feed.xml");

    afterEach(() => {
      try {
        unlinkSync(tempFile);
        // eslint-disable-next-line no-empty
      } catch {}
    });

    it("handles empty feed", async () => {
      writeFileSync(tempFile, wrapFeed(""));
      const result = await parseFile(tempFile);

      expect(result.products).toHaveLength(0);
      expect(result.batches).toHaveLength(0);
    });

    it("handles single product", async () => {
      const xml = wrapFeed(`
        <item>
          <g:id>1</g:id>
          <title>Solo</title>
          <description>Alone</description>
        </item>
      `);
      writeFileSync(tempFile, xml);

      const result = await parseFile(tempFile);

      expect(result.products).toHaveLength(1);
      expect(result.batches).toHaveLength(1);
      expect(result.products[0]).toEqual({
        id: "1",
        title: "Solo",
        description: "Alone",
      });
    });

    it("filters out items missing required fields", async () => {
      const xml = wrapFeed(`
        <item>
          <g:price>99.99</g:price>
          <link>https://example.com</link>
        </item>
        <item>
          <g:id>1</g:id>
          <title>Valid</title>
          <description>Good</description>
        </item>
      `);
      writeFileSync(tempFile, xml);

      const result = await parseFile(tempFile);
      expect(result.products).toHaveLength(1);
      expect(result.products[0]).toEqual({
        id: "1",
        title: "Valid",
        description: "Good",
      });
    });

    it("handles products with HTML entities in description", async () => {
      const xml = wrapFeed(`
        <item>
          <g:id>1</g:id>
          <title>Test</title>
          <description>&lt;html&gt;Some &amp; text&lt;/html&gt;</description>
        </item>
      `);
      writeFileSync(tempFile, xml);

      const result = await parseFile(tempFile);

      expect(result.products[0].description).toBe("<html>Some & text</html>");
    });
  });
});
