# Windows gallery presentation experiment

Can the same two public gallery sessions complete their installed GUI trials on a standard Windows x64 runner without an OpenGL context? This experiment changes the presentation binding in a temporary scripted build. It also disables cgo. It cannot isolate whether a difference comes from the driver, window initialization or library.

[Workflow](../../.github/workflows/r18-windows-software.yml) pins the public R12 session, R13 adapter and independent JavaScript comparison, R14 installer and independent crop checker, and the EvoForge reference. It runs on pull requests changing this directory or the workflow. The runner composes both renderers, adds the original scripted commands, switches the drawing import and rejects normal interactive launches. The unsigned MSI exists only on the disposable runner.

The GDI adapter supports one fixed-size client, opaque textures, system text and scripted actions. Each capture comes from the client device context into a fresh bitmap. A missing window, wrong crop, altered save or changed reference pixels must fail qualification. Review four PNGs, both first and reopened journals, CLI and cross-engine checks, removal with save retention and the independent observation count. Evidence lasts seven days. The MSI and verbose installation logs are excluded.

This trial does not qualify keyboard input, other DPI settings, physical displays, distribution, the OpenGL adapter or macOS.
