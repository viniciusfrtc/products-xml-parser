import { createReadStream } from "fs";
import path from "path";
import { createParser } from "../parser";
import { Product } from "../types";

const FEED_PATH = path.resolve(__dirname, "../../example/feed.xml");

function wrapFeed(items: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>${items}</channel>
</rss>`;
}

function parseXml(xml: string): Promise<Product[]> {
  return new Promise((resolve) => {
    const products: Product[] = [];
    const parser = createParser(
      (product) => products.push(product),
      () => resolve(products),
    );
    parser.write(xml);
    parser.close();
  });
}

function parseFile(filePath: string): Promise<Product[]> {
  return new Promise((resolve) => {
    const products: Product[] = [];
    const parser = createParser(
      (product) => products.push(product),
      () => resolve(products),
    );
    const stream = createReadStream(filePath);
    stream.on("data", (chunk: Buffer) => parser.write(chunk.toString()));
    stream.on("end", () => parser.close());
  });
}

describe("createParser", () => {
  describe(" parse example feed.xml correctly", () => {
    let products: Product[];

    beforeAll(async () => {
      products = await parseFile(FEED_PATH);
    });

    it("parses all 5 products", () => {
      expect(products).toHaveLength(5);
    });

    it("produces products with only id, title, and description", () => {
      for (const product of products) {
        expect(Object.keys(product).sort()).toEqual([
          "description",
          "id",
          "title",
        ]);
      }
    });

    it("correctly parses the first product", () => {
      expect(products[0].id).toBe("4530607");
      expect(products[0].title).toBe("Blauwe jeans - skinny fit");
      expect(products[0].description).toContain(
        "donkerblauwe jeans met oranje stiksels",
      );
    });

    it("parses all product ids in order", () => {
      expect(products.map((p) => p.id)).toEqual([
        "4530607",
        "4532526",
        "4530405",
        "4530809",
        "4531112",
      ]);
    });
  });

  describe("tag mapping", () => {
    const cases: [string, keyof Product, string][] = [
      ["id", "id", "plain-id"],
      ["g:id", "id", "g-id"],
      ["title", "title", "plain-title"],
      ["g:title", "title", "g-title"],
      ["structured_title", "title", "structured-title"],
      ["g:structured_title", "title", "g-structured-title"],
      ["description", "description", "plain-desc"],
      ["g:description", "description", "g-desc"],
      ["structured_description", "description", "structured-desc"],
      ["g:structured_description", "description", "g-structured-desc"],
    ];

    it.each(cases)(
      "maps <%s> to the %s property",
      async (tag, property, value) => {
        const baseFields =
          property === "id"
            ? "<title>T</title><description>D</description>"
            : property === "title"
              ? "<g:id>1</g:id><description>D</description>"
              : "<g:id>1</g:id><title>T</title>";
        const xml = wrapFeed(
          `<item>${baseFields}<${tag}>${value}</${tag}></item>`,
        );
        const products = await parseXml(xml);
        expect(products[0][property]).toBe(value);
      },
    );
  });

  describe("edge cases", () => {
    it("produces no products for an empty feed", async () => {
      const products = await parseXml(wrapFeed(""));
      expect(products).toHaveLength(0);
    });

    it("trims whitespace from tag values", async () => {
      const xml = wrapFeed(`<item>
        <g:id>  456  </g:id>
        <title>  Trimmed Title  </title>
        <description>  Trimmed Desc  </description>
      </item>`);
      const products = await parseXml(xml);
      expect(products[0]).toEqual({
        id: "456",
        title: "Trimmed Title",
        description: "Trimmed Desc",
      });
    });

    it("filters out tags not in TAG_TO_PROPERTY", async () => {
      const xml = wrapFeed(`<item>
        <g:id>1</g:id>
        <title>T</title>
        <description>D</description>
        <g:price>99.99</g:price>
        <g:sale_price>49.99</g:sale_price>
        <link>https://example.com</link>
        <g:image_link>https://example.com/img.jpg</g:image_link>
      </item>`);
      const products = await parseXml(xml);
      expect(Object.keys(products[0]).sort()).toEqual([
        "description",
        "id",
        "title",
      ]);
    });

    it("resets state between items", async () => {
      const xml = wrapFeed(`
        <item><g:id>1</g:id><title>First</title><description>D1</description></item>
        <item><g:id>2</g:id><title>Second</title><description>D2</description></item>
      `);
      const products = await parseXml(xml);
      expect(products[0]).toEqual({
        id: "1",
        title: "First",
        description: "D1",
      });
      expect(products[1]).toEqual({
        id: "2",
        title: "Second",
        description: "D2",
      });
    });

    it("calls endParsing even with no items", () => {
      const endSpy = jest.fn();
      const parser = createParser(() => {}, endSpy);
      parser.write(wrapFeed(""));
      parser.close();
      expect(endSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe("field validation", () => {
    let consoleErrorSpy: jest.SpyInstance;

    beforeEach(() => {
      consoleErrorSpy = jest.spyOn(console, "error").mockImplementation();
    });

    afterEach(() => {
      consoleErrorSpy.mockRestore();
    });

    it("skips products with id exceeding 50 characters", async () => {
      const longId = "x".repeat(100);
      const xml = wrapFeed(`<item>
        <g:id>${longId}</g:id>
        <title>T</title>
        <description>D</description>
      </item>`);
      const products = await parseXml(xml);
      expect(products).toHaveLength(0);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Skipping product with invalid field length:",
        expect.stringContaining('"id":"x'),
      );
    });

    it("skips products with title exceeding 150 characters", async () => {
      const longTitle = "x".repeat(200);
      const xml = wrapFeed(`<item>
        <g:id>1</g:id>
        <title>${longTitle}</title>
        <description>D</description>
      </item>`);
      const products = await parseXml(xml);
      expect(products).toHaveLength(0);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Skipping product with invalid field length:",
        expect.stringContaining('"title":"x'),
      );
    });

    it("skips products with description exceeding 5000 characters", async () => {
      const longDesc = "x".repeat(6000);
      const xml = wrapFeed(`<item>
        <g:id>1</g:id>
        <title>T</title>
        <description>${longDesc}</description>
      </item>`);
      const products = await parseXml(xml);
      expect(products).toHaveLength(0);
      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    it("accepts fields exactly at the limit", async () => {
      const xml = wrapFeed(`<item>
        <g:id>${"x".repeat(50)}</g:id>
        <title>${"y".repeat(150)}</title>
        <description>${"z".repeat(5000)}</description>
      </item>`);
      const products = await parseXml(xml);
      expect(products).toHaveLength(1);
      expect(products[0].id).toBe("x".repeat(50));
      expect(products[0].title).toBe("y".repeat(150));
      expect(products[0].description).toBe("z".repeat(5000));
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    });

    it("skips invalid products but continues processing valid ones", async () => {
      const xml = wrapFeed(`
        <item>
          <g:id>${"x".repeat(100)}</g:id>
          <title>Invalid</title>
          <description>D</description>
        </item>
        <item>
          <g:id>2</g:id>
          <title>Valid</title>
          <description>Good</description>
        </item>
      `);
      const products = await parseXml(xml);
      expect(products).toHaveLength(1);
      expect(products[0].id).toBe("2");
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    });
  });
});
