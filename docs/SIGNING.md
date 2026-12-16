# Signing and releasing

Releases are signed through [SignPath Foundation](https://signpath.org), free for open source.
The workflow is `.github/workflows/release.yml`. Until the SignPath values below are set, it
builds an unsigned installer.

## Set up once

1. Make the repo public, with a cleaned history (see `HANDOFF.md`).
2. Turn on two-factor login for GitHub. SignPath requires it there too.
3. Publish a first, unsigned release (steps below). SignPath only accepts projects that are already released.
4. Apply at https://signpath.org/apply. Windows will show **SignPath Foundation** as the publisher.
5. After approval, in SignPath: create the project, link the predefined trusted build system
   "GitHub.com", and add this artifact configuration as the default:

   ```xml
   <?xml version="1.0" encoding="utf-8"?>
   <artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
     <parameters>
       <parameter name="version" required="true" />
     </parameters>
     <zip-file>
       <pe-file path="agentpaw*.exe" product-name="agentpaw" product-version="${version}">
         <authenticode-sign />
       </pe-file>
     </zip-file>
   </artifact-configuration>
   ```

6. In GitHub, Settings, Secrets and variables, Actions:
   - Secret `SIGNPATH_API_TOKEN`: token of a SignPath user with submitter rights.
   - Variables `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_POLICY_SLUG`.

## Make a release

1. Set the same version in `app/src-tauri/tauri.conf.json`, `app/src-tauri/Cargo.toml` and `app/package.json`.
2. Push a tag: `git tag v0.1.0` then `git push origin v0.1.0`. The workflow stops if the tag and version differ.
3. Once signing is set up, approve two requests in SignPath, each within 2 hours: first the app,
   then the installer. SignPath can't open an NSIS installer, so the app is signed first and packed
   again (`tools/release/repack.mjs`).
4. Install the file from the draft release, run the smoke checklist in `PRODUCTION-PLAN.md`, then publish the draft.

The uninstaller inside the installer is not signed.
