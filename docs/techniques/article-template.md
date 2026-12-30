# Technique article template

Copy this outline into a new descriptive Markdown filename. Replace the instructions with actual findings; remove unfilled fields from a completed article or label them explicitly unavailable. Do not treat the template as an evidence record.

## Problem and context

Describe the concrete player-visible or engineering problem, scene and motion/geometry class. State what is observed versus inferred, and whether the goal is a correction, an aesthetic choice or an exploratory design.

## Technique and alternatives

Explain the mechanism in accessible terms, why it fits this scene, the important tradeoffs, other approaches considered, constraints and limitations. Distinguish mathematical or film principles from project-specific design decisions.

## Implementation

Link exact public source files and functions, immutable public commit and relevant asset provenance, including its build/runtime version. Explain how inputs, coordinate frames, units and outputs relate to the problem. Identify any intended discontinuity or approximation and whether the implementation predates or accompanies the article.

## Evidence

Record the baseline and candidate evidence separately using the [capture protocol](evidence-and-review.md). Include the actual command, evidence receipt, settings, matching tolerances and checksums. Present original matched images or motion examples with meaningful alt text and captions. Label diagrams, current-only views and unmatched or unavailable baselines; never supply an imagined historical image.

Compare measured results in stated units, including the interval sampled, maximum and relevant percentiles where useful, repeatability, and limitations. For motion, apply the [motion quality standard](motion-quality.md) to the specific motion class. Separate a source-derived calculation, a deterministic fixture and an observation from actual interactive play.

## Regression and acceptance

List the exact production function or input path under test, expected positive behavior, a negative control where appropriate, recorded build/commands/results and any result that could not be obtained. Preserve required geometry, collision, accessibility and ordinary qualification checks. Describe how a relevant desktop or portrait visual/motion review was performed and distinguish any physical-device/controller verification from responsive emulation.

Document justified, narrowly scoped exceptions and approved improvements to the test contract, if any. An unavailable measurement, unreviewed exception or failed mandatory gate is not a pass.

## Primary references

Give the author or standards body, work title, publication year or documentation version, and DOI or authoritative stable URL. Explain which claim each reference supports, and note version or applicability limitations. Prefer original research, authors' manuscripts and official tools/standards documentation. Cite sources in the text at the relevant claim.

## Review and limitations

State what the evidence establishes, what it cannot establish, the independent review result, any outstanding checks and the next useful improvement. Include only public-safe evidence and confirm provenance and sharing boundaries before publication.
