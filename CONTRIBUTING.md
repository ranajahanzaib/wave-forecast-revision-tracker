# Contributing

Contributions that improve the analysis, data provenance, accessibility, reliability or documentation are welcome.

## Before opening a pull request

1. Search existing issues and pull requests for related work. For substantial changes, open an issue to discuss scope before investing in implementation.
2. Follow the setup instructions in the [README](README.md). The project uses Rust, Go, Python with `uv`, and TypeScript with `pnpm`.
3. Keep source observations, reanalysis and operational forecasts distinct. Do not add synthetic observations or describe forecast agreement as accuracy.
4. For changes to calculations or data processing, include tests and document the eligibility rules, units, sample counts and provenance affected by the change.
5. Run the checks relevant to the change before submitting:

   ```bash
   make test
   make lint
   make build
   ```

## Pull requests

Use a clear, conventional title such as `fix: preserve snapshot gaps` or `docs: clarify observation matching`. Describe the reason for the change, its behavior, data or API impact, and the checks run. Include screenshots for visible interface changes. Call out any remaining limitations or compatibility changes.

By contributing, you agree that your contribution is submitted under the repository's [MIT License](LICENSE).

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md) in all project spaces.
