# Products XML Parser

A memory-efficient XML parser that streams product feeds and batches them for external service delivery.

## Overview

This application parses large XML product feeds, validates field lengths, and sends products to an external service in optimized batches (max 5MB per batch). It uses streaming to handle arbitrarily large XML files without loading them entirely into memory.

I tested a few different alternatives, as using SAX stream or fast-xml-parser lib, and decided to stick with the implemented solution as it was the most performant and without file size limits.

Something I would also implement in a real world product would be support for "structured\_" fields too, plus observability and real error handling - for the sake of this exercise, I kept it as a console.error only.

## Features

- **Streaming XML Parser**: Uses SAX parser to process large files efficiently
- **Smart Batching**: Automatically batches products up to 5MB before sending
- **Field Validation**: Enforces max lengths and required fields (ID: 50, Title: 150, Description: 5000)
- **Format Support**: Handles both standard and Google Shopping feed formats (`g:id`, `g:title`, etc.)
- **Error Handling**: Graceful handling of malformed XML and file errors

## Installation

```bash
npm install
```

## Usage

```bash
# Build the project
npm run build

# Run with default feed
node dist/index.js

# Run with custom feed
node dist/index.js path/to/feed.xml
```

## Development

```bash
# Run tests
npm test

# Lint code
npm run lint

# Format code
npm run format
```

## Project Structure

```
src/
├── index.ts           # Main entry point and workflow orchestration
├── parser.ts          # SAX-based XML streaming parser
├── batcher.ts         # Batching logic with 5MB size limit
├── external-service.ts # External service interface
├── types.ts           # TypeScript interfaces
├── constants.ts       # Configuration and mappings
└── test/              # Unit and integration tests
```
