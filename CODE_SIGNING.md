# Code signing policy

Status: planned application; AZaloHub has not been accepted by SignPath Foundation and current builds are unsigned.

If accepted, free code signing would be provided by [SignPath.io](https://signpath.io/), with a certificate by [SignPath Foundation](https://signpath.org/). The project will publish the assigned committers, reviewers and signing approvers before using the service. Each signing request must be approved manually in accordance with SignPath's requirements.

The Windows build workflow produces unsigned installers for testing. Signing configuration, verification and release publication will be added only after the project is accepted and the permitted signing scope is confirmed. Electron and other third-party components require particular attention to SignPath's rules for upstream binaries.

See the data section in [README.md](README.md) for an overview of local storage and network use. A complete privacy policy and third-party service disclosures still need to be reviewed before applying.
