<div align="center">

<img src="icons/icon-512.png" width="112" alt="">

<h1>Double-Sided Tape Warp Calculator (tape-warp-calc)</h1>

<p><b>A web tool that finds how much warp two flat plastic plates can each have when bonded with 3M GT7100 acrylic foam tape.</b><br>
It checks the stress, elongation, and peel energy at the tape edge from the springback of warped plates bonded flat, and whether pressing closes the gap, then gives the allowable warp and a chart of the bondable range.</p>

<p>
<a href="https://kotaooka.github.io/tape-warp-calc/en/"><b>Open the web app</b></a> ·
<a href="https://kotaooka.github.io/qc-workbench/en/"><b>QC Workbench</b></a> ·
<a href="#features"><b>Features</b></a> ·
<a href="#verification"><b>Verification</b></a> ·
<a href="README.md" lang="ja"><b>日本語</b></a>
</p>

<p>
<a href="https://github.com/kotaooka/tape-warp-calc/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/kotaooka/tape-warp-calc/test.yml?branch=main&style=flat&label=tests" alt="tests"></a>
<img src="https://img.shields.io/badge/PWA-offline-1d5c96?style=flat" alt="PWA offline">
<a href="LICENSE"><img src="https://img.shields.io/github/license/kotaooka/tape-warp-calc?style=flat&color=1d5c96" alt="License"></a>
</p>

<p>
<img src="docs/screenshots/en-main.png" width="800" alt="Screen: the overall verdict, inputs, 3D view after release, and the table of checks">
</p>

</div>

- No installation needed: open it in your browser.
- **Your data and files never leave this device.** All calculations run in your browser.
- The fonts (BIZ UDPGothic, IBM Plex Mono) are loaded from Google Fonts, so opening the page connects to Google's servers.
- Your inputs are saved in this browser and restored the next time you open it.
- Once opened, it **works offline**. You can also add it to your phone or PC as an app.

<p>
<img src="docs/screenshots/en-before.png" width="480" alt="3D view (before bonding)">
<img src="docs/screenshots/en-end.png" width="480" alt="3D view (curl at one end, after release)">
<img src="docs/screenshots/en-3d.png" width="480" alt="3D view (after release)">
<img src="docs/screenshots/en-bolt.png" width="480" alt="3D view (bolt at one end + tape across the other end, before bonding)">
<img src="docs/screenshots/en-explain.png" width="480" alt="Guide tab (figures and formulas)">
<img src="docs/screenshots/en-mobile.png" width="200" alt="Phone screen (dark)">
</p>

## Features

### Why warp matters

When a warped plate is pressed flat and bonded with double-sided tape, it tries to return to its original warp after you let go. The tape holds it back, so the tape carries a force in the peeling direction for as long as the parts stay bonded. The force is not spread evenly over the tape; it concentrates near the edges. If the tape edge cannot resist it, the tape starts peeling there. This tool finds how large the total warp of the two plates can be while that force stays within the allowable value of the tape.

### Inputs

The inputs used most are under "Application" and "Parts". Open "More settings" for the test condition, substrate, foam modulus, allowables, length across ℓ, and distance from the end e.

- **Tape**: product (12 types from GT7102 to GT7140; thicknesses from the TDS), the test condition for the 180° peel adhesion (initial, normal, high temperature 80 °C, heat aging, warm water) and substrate (painted panel, PVC panel, or the lower of the two), and the foam modulus
- **Application**: tape layout (along the full length, or a bolt at one end + tape across the other end), bond length L (along the warp; from the bolt to the end for the bolt layout), tape width b, warp shape (bow, or curl at one end with the curled length a), and the pressing method (roller or hand pressure, or clamping between flat plates) with the application pressure. For the bolt layout, also the tape length across ℓ (blank for the plate width), the distance e from the end to the tape, and the bolt condition (clamped or pinned). For the bolt layout, "Push at the tape center" is also available as a pressing method, with the pushing force P (N or gf)
- **Parts A and B**: material (typical values for PP, ABS, PC, PMMA, PC/ABS, PA6, POM, PS, PVC, and PBT, custom, or rigid), modulus and Poisson's ratio, thickness, width, and warp δ (for a bow, how far the center of length L lifts when the plate lies on a surface plate; for a curl, how far the curled end lifts from the flat part)
- **Allowables**: allowable stress (static load 1.7 kPa, dynamic load 85 kPa, or custom), allowable strain (optional), and the peel safety factor

### Outputs

- Overall result in three levels: ○ Bondable (edge stress and strain within their allowable values) / △ Verify with a trial (stress or strain exceeds its allowable value, but the peel force and peel energy do not) / ✕ May peel (peel force or peel energy exceeds its allowable value) or ✕ Gap does not close. Also shows the safe limit S and the peel limit S<sub>peel</sub> on the total warp (A + B). When a limit or the gap closable by pressing exceeds the model range (L/100 of total warp, or a/50 for the one-end curl), the tool shows "○ mm or more (outside model range)" instead of a number
- Table of checks: edge stress and edge strain (elongation; exceeding gives △), peel force (total edge tension divided by the tape width; the total in N is in the copied results), peel energy, and gap (exceeding gives ✕). When no allowable strain is entered, the edge strain is under "Reference values". For reference, the direction with a gap at the center (for a bow) and plates warped the same way
- When pushing at the tape center in the bolt layout: whether the pushing force closes the gap, and for reference, the force needed to close the entered warp and the force needed to close the warp limit set by stress and peel (with the plate width, thickness, and distance from the bolt fixed: how much warp can be bonded, and how hard to push)
- 3D view: move through before bonding → pressing → release with the buttons or playback. Drag to rotate, and use Ctrl + wheel or pinch to zoom. Warp and elongation are exaggerated, and tape over the allowable stress is shown in the caution color. For the bolted layout, the pressing view shows the plate shape when only the tape area is pressed, together with the pressing tool (flat when clamping between flat plates). If the force is enough, it shows the moment the gap just closes; if not, the gap that remains. The calculation is a 1D model that is uniform across the width, so warp across the width and twist are not shown
- Chart of the bondable warp range (δA on the horizontal axis, δB on the vertical axis) with the point for the entered warp
- Distribution of the tape elongation along the length, with lines for the allowables
- Copy results (tab-separated for Excel)
- Guide tab: figures and formulas for the model, warp shapes, bonding steps, and elongation distribution, and a table of intermediate values with the current inputs (bending stiffness EI, spring constant k, β, curvature κ, edge elongation, stress, strain, and peel energy, peel force, closable gap, and limits S<sub>peel</sub> and S)

### Warp direction

The check uses the direction where the plates touch at the center and have gaps at both ends. In this direction the tape at the edges is pulled after release, which is the worst case for peeling. In the direction with a gap at the center, the tape at the edges is compressed and tension appears a little inside the edge (about 21 % of the edge value for long plates). For two plates warped the same way, only the difference in warp matters. For the one-end curl, the check uses the direction where the curled ends of the two plates open apart. Both plates are assumed to curl over the same length a at the same end. For the bolt layout, the check uses the direction where the free ends of the two plates open apart, and the opposite direction (the other tape edge is pulled) is shown for reference.

## Calculation definitions

The Guide tab shows the figures, formulas, and intermediate values with the current inputs. In short:

- The two plates are treated as beams joined by the tape, modeled as springs (a Winkler foundation). Plate bending stiffness EI = E·B·t³ / (12(1−ν²)), tape spring constant k = (E<sub>tape</sub> / h)·b, and warp curvature κ = 8δ / L² for a bow, or κ = 2δ / a² only within the curled part for the one-end curl (0 elsewhere)
- The equation for the opening between the plates, u⁗ + 4β⁴u = 0 with 4β⁴ = k(1/EI<sub>A</sub> + 1/EI<sub>B</sub>), is solved with zero bending moment and shear force at both ends (Hetényi, Beams on Elastic Foundation). For the one-end curl, the flat part and the curled part are solved separately and joined with continuous opening, slope, bending moment, and shear force at the boundary. Some tension also appears near the start of the curl, and at the uncurled end when a is close to L or the tape is soft, but the largest value over the whole length is at the curled end, and that value is used in the checks (confirmed by tests)
- Edge stress σ = (E<sub>tape</sub>/h)·u<sub>end</sub>, strain u<sub>end</sub>/h, and peel energy G = ½·(E<sub>tape</sub>/h)·u<sub>end</sub>². G is compared with G<sub>c</sub> = 2P from the 180° peel adhesion P, divided by the safety factor
- The total edge tension is the stress integrated over the tape width from the edge to where the elongation reaches 0 (F = (E<sub>tape</sub>/h)·b·∫u dx). The springback is not an external force, so tension and compression in the tape add up to 0
- The peel force q = F/b = (E<sub>tape</sub>/h)·∫u⁺dx (for the bolt + cross tape layout, the strip tension divided by ℓ) is treated as the force per width in a peel test and compared with the 180° peel adhesion P divided by the safety factor
- Three-level result: 3M's published data has no criterion for peeling under a force that keeps pulling the edge apart for a long time, such as warp springback. The tool therefore compares the edge stress with the allowable stress (default: the 1.7 kPa static load guideline) on the safe side, and the peel force and peel energy with the peel adhesion on the peel side, and reports the range in between as "△ Verify with a trial". The peel limit S<sub>peel</sub> is the smallest of the peel force, peel energy, and gap limits, and the safe limit S is the smallest of all
- The gap is compared with the amount pressing can close: the cantilever deflection p·b·(L/2)⁴/(8EI) for both plates (p·b·a⁴/(8EI) with a cantilever of length a for the one-end curl). Tape compression is not added, because the tape compresses only after the plate reaches it
- **Bolt at one end + tape across the other end**: the plates are fastened together by a bolt, and near the other end a tape of width b is applied across the plate over a length ℓ. The same equation for u(x) is solved with u⁗ + 4β⁴u = 0 (k = (E<sub>tape</sub>/h)·ℓ) only inside the tape strip and u⁗ = 0 elsewhere; at the bolt either clamped (u = 0, u′ = 0) or pinned (u = 0, u″ = κ), zero bending moment and shear force at the free end, and at segment boundaries continuous opening, slope, and shear force with the bending moment jumping by the warp. The warp δ is measured over L, and the plate is treated as a cantilever whose tangent is flat at the bolt (gap 4δ at the end). The checks use the largest elongation in the strip. The strip carries the moment that keeps the plates flat, M = κ/(1/EI<sub>A</sub> + 1/EI<sub>B</sub>), so when the bolt is clamped, the strip is much stiffer in rotation than the plates, and the plates do not bend within the strip (small βb), the edge stress is about 6M/(ℓ·b²) (larger than this with a pin): inversely proportional to b². In practice a narrow strip tilts as a whole, so widening b can even raise the stress. Widening it further lowers the stress, and once the plates bend within the strip it hardly changes. A longer L lowers the stress when the warp δ is the same, because κ = 8δ/L² gets smaller, but not when κ is the same. The gap is checked only when clamped, by whether the cantilever deflection under p·ℓ on the tape only closes the original gap at both edges of the strip. With a pin, the plates rotate at the bolt and close, so the gap is not checked
- **Pushing at one point at the tape center** (bolt layout, clamped): a tool pushes part A from its side at the center of the tape strip, x<sub>c</sub> = L − e − b/2, with force P across the whole strip length ℓ, and part B does not move. The gap at both edges of the strip is checked against the deflection of part A as a clamped cantilever under a point load partway along it, w(x) = P·x²(3x<sub>c</sub> − x)/6EI<sub>A</sub> (x ≤ x<sub>c</sub>), P·x<sub>c</sub>²(3x − x<sub>c</sub>)/6EI<sub>A</sub> (x > x<sub>c</sub>) (Roark's cantilever table). Only A bends, so the needed force is larger than with the roller calculation, which treats both plates as squeezed and bending (on the safe side). The closable amount is proportional to P, so the needed force is proportional to the warp sum. The plate bending stiffness is E·B·t³/(12(1−ν²)) as elsewhere in this tool, so for the same dimensions the force is 1/(1−ν²) times (about 1.16 times for PC) larger than in the [cantilever deflection calculator](https://kotaooka.github.io/cantilever-calc/) (E·b·h³/12)

Sources of the defaults:

| Value | Default | Source |
|---|---|---|
| Products, thicknesses, 180° peel adhesion, shear strength | TDS tables | [3M Acrylic Foam Tape GT7100 Series Technical Data Sheet (December 2025)](https://multimedia.3m.com/mws/media/2427223O/3m-acrylic-foam-tape-gt7100-series-technical-data-sheet.pdf) |
| Allowable stress, static load | 1.7 kPa (57 cm² of tape holds 1 kg) | 3M VHB Tape 4941 TDS (October 2022), p. 4 |
| Allowable stress, dynamic load | 85 kPa | Same as above |
| Application pressure | 100 kPa | 3M VHB Tape 4941 TDS (October 2022), p. 3 |
| Foam modulus | 0.4 MPa | **Not an official GT modulus.** A secant modulus of 0.10 ÷ 0.25 from the GT7112 compression load on p. 2 of 3M's Japanese TDS for the GT7100 series (GT71-J-1, October 2014): the load at 25 % compression of a 25 × 25 mm stack about 10 mm high compressed at 10 mm/min, about 0.10 MPa at 23 °C, read from the graph. It comes from a large compression, so it may differ from the modulus for small tension |
| Plastic modulus and Poisson's ratio | Typical values at 23 °C | Modulus from each resin maker's ISO 527 data (grades in docs/development.md). Poisson's ratio from the Professional Plastics property table and Evonik's PLEXIGLAS document. The Poisson's ratios for PBT, PP, rigid PVC, and PC/ABS are common values without a source |

## Notes on use

- **The foam modulus is not an official value.** Results depend strongly on it (the edge stress is roughly proportional to the square root of the modulus). Replace it with a measured value or one from a 3M application engineer. The modulus changes a lot with time and temperature (it drops over time and rises at low temperature)
- Results are elastic values right after bonding. The foam relaxes over time (as stated in the TDS), so the springback force becomes smaller in the long run
- The static and dynamic load allowables are averages over the whole tape. This tool compares them with the maximum at the edge, so the check is on the safe side. Dynamic load is a guideline for short-term forces, so choosing it makes a ○ result optimistic
- Peel adhesion comes from a fast test that pulls the tape off within tens of seconds. Under a long-lasting springback force, the tape can peel even when the peel force is below peel adhesion ÷ safety factor. When the result is "△ Verify with a trial", bond real parts and keep them at the service temperature to check
- Only warp in one direction (bow and one-end curl) is handled. The one-end curl is treated as a uniform arc, and the curled length a is the same for both plates. Warp in two directions, twist, bending across the plate width, frame-shaped or spot bonding (other than the bolt + cross tape layout), deformation around the bolt hole or variation in bolt tightening, differential thermal expansion, and external loads are not included
- Warp is treated as a shallow arc. When warp exceeds 1 % of the length (2 % of the curled length a for the one-end curl), the error grows. When a limit or the closable gap exceeds this range, the tool shows "outside model range" (meaning that check sets no limit within shallow warp)
- The gap check only tells whether the plates reach the tape. For the tape to wet out, press so that the tape gets about 100 kPa, as 3M recommends. A caution is shown when the entered pressure or pushing force, minus the part spent bending the plates to close the gap, leaves less than 95 kPa on the tape (the result does not change)
- In the bolt layout, pressing only at the tape brings the middle of the plates together first. If they come closer than the tape thickness, they touch, which raises the needed force or keeps the gap open. This is not calculated; only a caution is shown (the plates are assumed to be one tape thickness apart at the bolt as well)
- Low surface energy plastics such as PP and PE need a primer or surface treatment (3M documents). The peel adhesion values are for the substrates in the TDS tests (automotive painted panels and PVC panels with adhesion promoter)

## Verification

The calculation is implemented without external libraries and has verification tests (1510 checks) that run on GitHub Actions on every push.

- The TDS table values (thickness of 12 products, 180° peel adhesion under 10 conditions, and shear strength under 6 conditions, 204 values in total) are checked against values copied separately from the PDF
- The elongation distribution between the two plates is checked against an independent Python solution (scipy `solve_bvp`) of the fourth-order differential equations of the two beams, written without this tool's code (4 combinations, βL = 1.9 to 14.6, 6 points each, plus 2 with a rigid part). The largest relative difference is 1.0×10⁻¹⁰
- The elongation distribution for the one-end curl is checked against an independent Python solution (scipy `solve_ivp`) that integrates the two beams from the left end to the right end by the shooting method with the curvature given for each segment (7 combinations, a/L = 0.05 to 0.9, βL = 1.9 to 14.6, 9 points each, plus 1 with a rigid part; the rigid part is held fixed in its own warped shape). The largest relative difference is 1.1×10⁻⁹. Tests also confirm that a = L matches the bow solution, that a long curl (βa > 20) matches the semi-infinite beam result κ/(2β²), that tension and compression balance, that the largest elongation over the whole length is at the curled end, and that very long plates (L = 10⁵ to 10⁶ mm) still give the tension zone predicted by the semi-infinite beam
- The elongation for the bolt + cross tape layout is checked against values solved in Python without this tool's code (scipy `solve_ivp`, shooting the two beams from the bolt to the end): 9 combinations (6 clamped, 3 pinned; bow and curl; e = 0 to 20 mm; βb = 0.18 to 5.4; two with a rigid partner), 120 points in all. The largest relative difference is 1.4×10⁻⁸. Tests also confirm that with a pin the first moment of the elongation in the strip is zero (moment balance about the bolt), that the closable gap when clamped matches numerical integration, and that for small βb with the strip holding the plates flat the edge stress approaches 6M/(ℓ·b²) within 1 %
- For long plates (βL > 20), the edge deflection κ0 / (2β²) and the inner minimum −e<sup>−π/2</sup>·κ0 / (2β²) match the closed-form solution for a semi-infinite beam with an end moment (Hetényi)
- The deflection when pushing at one point at the tape center is checked against an independent Python solution (scipy `solve_bvp`) of the cantilever split before and after the load point, written without this tool's code (6 combinations, 18 points), and the needed force against the value derived from it. The largest relative difference is 5.6×10⁻¹⁶. Tests also confirm that with a rigid partner, the force–deflection relation at the load point matches the [cantilever deflection calculator](https://kotaooka.github.io/cantilever-calc/) (P = 3EI·δ/L³), and that pushing with the needed force makes the gap ratio exactly 1 while 1 % less gives ✕
- The closable gap is checked against the cantilever deflection formula qa⁴/(8EI) for both plates
- The total edge tension is checked against the semi-infinite beam closed form κ0/(2β³)·e<sup>−π/4</sup>·sin(π/4) (tension zone π/(4β)), and the tension and compression in the tape balance (the integral over the whole length is 0)
- The elongation integral ∫u⁺dx used for the peel force is checked against the scipy solutions above, integrated on a fine grid (4 bows, 8 one-end curls, and 9 bolt + cross tape cases; 21 in total). The largest relative difference is 5.7×10⁻⁷. The boundaries of the three levels are also checked (✕ when the peel force is 1% above the allowable value, △ when 1% below, △ when only the stress exceeds, and ✕ when the gap does not close)
- Zero warp gives zero elongation; rigid parts, plates warped the same way (only the difference matters), limits independent of warp, and errors for invalid input
- Published example: in the finite element analysis by Salmon et al. (3M, 2013, PSTC), glass with 0.33 % warp (2440 × 1510 × 6.4 mm) bonded in a frame pattern with tape 25 mm wide and 2.23 mm thick has a maximum tape tension of 48 kPa right after release. The same dimensions in this tool's 1D model (glass E = 72 GPa, tape E = 1.5 MPa, the two long sides as b = 50 mm) give 63 kPa at the edge, the same order of magnitude. The paper uses 3D frame bonding with the maximum on the inner edge of the short-side strip, so the shape differs from this 1D model, and this is not a confirmed match
- English version: every Japanese text on the page and in the scripts has a translation, the generated English page matches the Japanese page, no Japanese remains in the English page, and the placeholders ({0} and so on) match in each translation

## For developers

File structure, tests, and release steps are in [docs/development.md](docs/development.md) (in Japanese).

## License

[MIT License](LICENSE)
