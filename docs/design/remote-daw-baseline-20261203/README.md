# DnBOX Remote DAW workspace baseline · 2026-12-03

The owner selected **A on desktop and B on touch**. Use both presentations for one Remote workspace. This selection establishes the reference for redesign work. Keep the earlier owner PDF, its correction notes, and its tests as historical regression evidence. The checked-in Rule 20 and R1 still cite the earlier baseline. Apply the updated reference through their versioned owner process before judging the redesigned pages against it.

## Desktop · A

Keep the global transport visible. The Session matrix uses track columns and scene rows with distinct actions for opening a clip, launching it, stopping its track, and launching a scene. Arrangement uses the left browser, a wide time grid, right-side track controls, and a bottom editor. Keep the active target visible while switching between Clip, Sound, Motion, and Mix.

- [Session](a-desktop-session.png)
- [Arrangement](a-desktop-arrangement.png)
- [Motion](a-desktop-motion.png)

## Touch · B

Use selected-track navigation and a focused editor in phone portrait, with an explicit route back to the workspace. In landscape and on a tablet, retain the arrangement timeline and a collapsible dock when space permits. The transport remains reachable in both editor treatments. Use the R22 40 CSS px minimum for touch controls and aim for 44 CSS px where the layout permits.

- [Phone Session](b-phone-session.png)
- [Phone landscape Arrangement](b-phone-landscape-arrangement.png)
- [Tablet Motion](b-tablet-motion.png)

Use primary coarse-pointer capability as the initial automatic selector for B. A hybrid device with a primary fine pointer starts in A. Workspace settings offer Auto, Desktop, and Touch so a user can select B with a mouse attached and return to A without reloading or reissuing commands. Viewport size and orientation control compact or expanded presentation within the active layout. Verify a layout switch on a hybrid device and an orientation change on touch.

## Shared behavior in both layouts

- Store project, track, clip, scene and Motion target by stable identity. Layout switching preserves selection, the active editor tab and focus anchor, timeline position, zoom, transport, capture and arm state, overrides, and undo history. Keep the original request ID for each unacknowledged command and apply its acknowledgement once without replaying it on a layout change. An interrupted pointer gesture cancels its uncommitted edit before layout changes.
- Keep focused, pending, queued, playing, muted and stopped states independent. Device acknowledgement decides what has taken effect. Scene and clip requests follow the same queue rules in both layouts, including simultaneous requests on different tracks and replacement of an earlier pending request on the same track. Empty scene slots default to No change. An explicit Stop slot or track stop uses the selected supported launch quantization. Global transport Stop is immediate. Repeated clip launch follows a single consistent retrigger policy and has no implicit stop.
- Keep Session authority and Arrangement restore explicit. Capture at device time. Clip insertion preserves unaffected timeline material on both sides of an overlap. Capture and its undo use the same commands in both layouts.
- Keep modeless editing, the thin velocity/chance/pitch/pan lane, and existing BREAK, project, recovery, and installer behavior. Bass A/B may use a piano roll. Drum and BREAK editing use their task-specific grids.
- Keep continuous and stepped Motion, manual override and restore, and recording independent of editor visibility. Preserve track and clip scope when switching a layout. Advertise device-backed options through negotiated capabilities and real state.
- Reuse the qualified R22 labels, units, glyphs and states. The screenshots use the prototypes’ available R22 manifests and simulated values. The full firmware-source parity audit remains a separate gate.

## Evidence and acceptance

The final prototype HTML digests are A `cb2582bf6652f01fa5e979f7235c5d2b2adfd7f4329f529a8b80dde76247b9c7` and B `99987ee9abeb39031ace84d8201bd2927f608655a680a7e2cb81da9b3d2d06e5`. Shared scenario digest is `624b7a8199a110a5ade3b5d601598860e271e9aaec5b6f0ebb1d86d9455bfbe0`. Separate simulated prototypes passed the common browser scenario at six viewports, including Motion drag cancellation at five emulated touch sizes. No test yet exercises a combined layout or a native device with this design.

In production, run the same scenario in both layouts and switch presentations mid-session. Check a selected clip, a queued launch, a pending device write, an armed recording and an interrupted drag. Apply the full plan's visual, firmware, storage, realtime, and physical transport gates before release.
