# Observatory contributor checks

Run `npm ci` and `npm run qualify:site` before release; full ordinary tests, strict actual mesh depth/camera audit and exact Worker build/route checks are required. Findings or partial audit coverage are never a pass. Exercise relevant browser and input paths and distinguish real device checks from responsive/source tests.

Keep the public standalone demo offline with synthetic data. Never introduce account identifiers, credentials, private deployment configuration, real board/chat content or private source history. Preserve editable original Blender sources, deterministic exports, explicit asset attribution and public source provenance. Review generated output and assets independently before publication.
