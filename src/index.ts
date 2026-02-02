import { createReadStream, existsSync } from "fs";
import ExternalService from "./external-service";
import { createParser } from "./parser";
import { createBatcher } from "./batcher";
import { Product } from "./types";

const feedPath = process.argv[2] ?? "./example/feed.xml";

if (!existsSync(feedPath)) {
  console.error(`Error: Feed file not found at path: ${feedPath}`);
  process.exit(1);
}

const service = ExternalService();

const batcher = createBatcher((batch: Product[]) => {
  if (batch.length > 0) {
    service.call(JSON.stringify(batch));
  }
});

const parser = createParser(
  (item: Product) => {
    batcher.addProduct(item);
  },
  () => {
    batcher.flush();
  },
);

const stream = createReadStream(feedPath);

stream.on("error", (err) => {
  console.error(`Error reading feed file: ${err.message}`);
  process.exit(1);
});

stream.on("data", (chunk: Buffer) => parser.write(chunk.toString()));

stream.on("end", () => {
  parser.close();
});
