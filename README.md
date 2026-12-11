# Eterc Core

Composable app runtime for Next.js. Collections, elements, and templates that
become real business apps.

```mermaid
flowchart LR
  Studio["Eterc Studio"] -->|creates| Project["Project"]
  Core["Eterc Core"] -->|scaffolds| Project
  Project --> Runtime["App runtime"]
  Runtime --> Data[(Collections)]
  Runtime --> Elements["Elements"]
  Runtime --> Templates["POS · School · Helpdesk"]
```

## Quick start

```bash
npm install
cp .env.example .env
npm run dev
```

Open <http://localhost:3000>. The first run opens the setup wizard.

Node.js 22 or newer.

## Links

- Product: <https://eterc.app>
- Documentation: <https://eterc.app/docs>

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities through
[SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
