# Seasonality Heat Map for Zoho Analytics

A dependency-free custom visualization inspired by the supplied Yahoo Finance seasonality screenshot. This repository produces an uploadable Zoho plugin and a standalone interactive demo. It does not fetch Yahoo prices or connect to a Zoho workspace.

## Install

Zoho's current documentation lists Custom Visualizations as an **Enterprise** feature; an **Account or Organization Admin** must upload a plugin.

1. Upload `dist/seasonality-heatmap-zoho.zip` in the chart builder → **Custom Visuals → My Visuals → Add Visuals**, or **Organization Settings → Custom Extensions → Visuals → Upload Visuals**.
2. Select **Seasonality Heat Map**.
3. Map one dimension to **Rows**, another to **Columns**, and one numeric measure to **Value**. For seasonality, use Year, Month, and Monthly Return. Date dimensions can use Zoho's YEAR/MONTH buckets; their raw values may be epoch milliseconds. Select the measure aggregation that gives the intended value for each year/month pair.
4. Generate the graph. Open **Settings → Custom** to configure the chart.

See [Zoho's official custom visualization documentation](https://www.zoho.com/analytics/help/creating-reports/custom-visualizations.html).

## Update an existing installation

Use the existing visual's **Update** action under **Organization Settings → Custom Extensions → Visuals**, and upload the new `dist/seasonality-heatmap-zoho.zip`. Keep the existing visual rather than creating another copy. Existing title and font setting IDs are retained. The old “Calendar / ascending” option migrates to Ascending, and removed Source order migrates to Ascending for columns / Descending for rows. The Default/Custom font switches and sign-based color endpoints have been removed. Existing font family, size, style and color values now apply directly. Color selection uses the new gradient settings.

## Controls

| Menu under Settings → Custom | Controls |
| --- | --- |
| Format | Row/column dimension title overrides; font family, size, regular/bold/italic/bold italic, color — every change applies directly |
| Axes | Axis sides, transpose, Ascending/Descending order, data label visibility/alignment, Data Label formatting, decimals, compact rows |
| Advanced | Total-column controls, summary toggles and titles, independent fonts, and Drill down (Off by default) |
| Palette | Native Zoho gradient, preset or custom gradient; Automatic or an explicit color count; legend visibility |

- Place the column labels at the top or bottom and the row labels at the left or right. Swap rows and columns to put either dimension on either axis.
- Hide the total column or show it first/last among data columns. Its title is editable.
- Enable one of each summary: average, median, sum, and positive/negative counts. Each has an editable title. Summaries stay above data rows, even with bottom column labels. Their fixed order is positive/negative, average, median, sum.
- Ascending/Descending sorting recognizes exact English month names and numbers 1–12; other categories sort naturally. Date buckets sort by the original date value. Sorting never replaces dimension values with invented labels or sequence numbers.
- **Show data labels** hides the numeric labels in data cells, including totals, while preserving colors, tooltips, accessible values, and the summary rows.
- **Data label alignment → Left / Center / Right** aligns values inside data cells, totals, and summary rows (including comparison counts). Right is the default. Center places labels in the horizontal center of each cell; numeric cells are vertically centered. Axis labels keep their own alignment.
- **Data Label → Zoho column format** (the default) uses Zoho's numeric formatter. Set decimal places in Zoho's Format controls in this mode. The plugin's decimals setting applies to Number, Percent points, and Percent fraction.
- The font controls under **Advanced** apply directly to all total headers/cells and all summary labels/values. No font mode switch is required. In the demo, fields have consistent full widths. The plugin manifest does not control the layout of Zoho's own settings widgets.
- Both font-family dropdowns contain exactly, in order: **Default, SansSerif, Serif, Arial, Courier New, Georgia, Tahoma, Times New Roman, Trebuchet, Verdana, Comic Sans MS, Lato, Puvi**. Default inherits the surrounding chart/application family (and Advanced Default inherits the chart family); SansSerif/Serif use browser generics; Trebuchet uses Trebuchet MS. Existing saved Trebuchet MS values migrate to Trebuchet. Lato and Puvi include Zoho's registered aliases (`LatoReg` and `Zoho_Puvi_Regular`). The visual uses fonts already available to the browser/Zoho page; it does not download or redistribute font files. Outside Zoho, a missing font uses its browser fallback.

## Gradient palettes

- **Gradient → Zoho palette** reads the entire color array from Zoho's native Palette selection. Hex, RGB, and RGBA values are supported, including transparency and sparse arrays. A single color produces a monochrome gradient; an empty/invalid palette falls back to Viridis. The palette is read again on every render.
- Other presets are **Viridis, Blues, Teal, Sunset, and Spectral**. These use the same colors regardless of changes to Zoho's native palette.
- **Custom gradient** accepts 2–12 hex colors in order, for example `#440154, #21918c, #fde725`. These are gradient stops across the value range, without positive/negative roles.
- **Color count → Automatic** smoothly interpolates all gradient stops. Selecting a number produces exactly that many color bands (2–12, 16, 24, or 32). The legend matches the cell colors.
- Colors span the lowest to highest non-missing cell values, including all-positive or all-negative data. Equal values use the gradient midpoint. The total column uses its own range. A light tint keeps the selected label font readable.

## Native formatting and API boundaries

Both dimension axes call `ZAViz_Utils.getFormattedValue()` with the original dimension value and the appropriate one-based **utility column index**. Zoho's short/long dimension formatting can therefore change displayed labels without changing the pivot keys, ordering, or raw drill-through values. If the formatter is unavailable or returns an unchanged timestamp, YEAR/MONTH/QUARTER date buckets have a UTC date fallback. For example, a YEAR value of `1767225600000` renders as `2026`. Other numeric identifiers are never guessed to be dates.

The renderer reads dimension descriptors directly from `metaData.columns`, using `dropBoxName` to find the mapped columns. It supports current `columnName`, legacy `columnname`, and nested column-format names. It does not call the unsupported `getColumnData` utility. Zoho can expose callable stubs for unknown utility names that display alerts when invoked, so a `typeof` guard or `try/catch` is insufficient. Explicit titles under **Custom → Format** and **Custom → Advanced** take precedence. Blank Advanced titles are preserved. Partial, omitted, or empty custom settings during a refresh retain previously supplied values for that container. Passing the complete defaults resets settings. A saved report must still pass its saved `customSettings` and title metadata when reopened; the plugin does not modify Zoho's report metadata or store settings in browser storage.

Zoho's implementation reference specifies `getSuitableStyle('background')`, `getSuitableStyle('fontColor')`, and `getSuitableStyle('legendColor')`. The last returns an **array of RGBA colors**, rather than just one hex accent. The renderer now accepts this actual palette shape. See [Zoho's runtime API reference](https://github.com/zoho/analytics-mcp-server/blob/main/skills/custom-visual-zoho-analytics/references/api-rules.md) and [implementation corrections](https://github.com/zoho/analytics-mcp-server/blob/main/skills/custom-visual-zoho-analytics/references/version-learnings.md).

The manifest defines plugin controls under **Custom**. Native Palette changes drive the gradient when **Gradient → Zoho palette** is selected. Font changes use **Custom → Format / Advanced**. A native title edit must be supplied back to the renderer in the report metadata to survive a full reload; verifying native Format saving/reopening requires the affected report URL and a live Zoho session.

## Calculation rules

- Every summary operates on the **displayed cell values** in its column after Zoho filters and aggregation. Average is an unweighted average of cells. An average of pre-aggregated averages is not a weighted record-level mean. Median is the median of cells, not underlying records.
- Missing or null values are excluded. Numeric zero is included in average, median, and sum, and counted separately from positive/negative. An entirely missing column displays `—`, including its counts. Missing categories absent from the dataset are not invented.
- **Comparison** (previously “Show Up / Down”) shows counts of values strictly above/below zero. Its tooltip also reports zero and non-missing counts. Its saved setting ID and editable row title are retained. It does not add a win-rate row.
- Totals always sum non-missing displayed cells. The calculation selector has been removed; older saved calculation choices are ignored. For example, +10% followed by −10% gives a 0% sum.
- **Percent points** means `5` displays as `+5.00%`. **Percent fraction** means `0.05` displays as `+5.00%`. Choose this explicitly to match the raw values Zoho passes.
- **Only total complete rows** requires a value for every displayed column. It does not require 12 months if fewer than 12 columns exist in the filtered data. Otherwise partial totals use available cells.
- Summaries in the total column summarize the row totals. Summaries never include other summary rows.
- Duplicate row/column pairs produce a visible error. Aggregate the Value measure by the two dimensions in Zoho. The duplicate-cell option and its client-side merge behavior have been removed.
- Cell colors follow the full data range, with no sign-based endpoints; totals use their own range. Cell text, signs, and counts provide information beyond color.
- Swapping axes happens before totals and summaries are computed. Totals consequently summarize the newly displayed rows.

## Input contract

`generateCustomVisual(container, data, metaData)` follows Zoho's custom visualization API. `data` is an array of raw row arrays, not formatted strings. Mapping uses the role descriptors and zero-based `dataindex` (with `colIndex`/`columnIndex` fallbacks); configurable values come from `metaData.customSettings`. Utility and interaction API indices use the resolved data index plus one, following Zoho's implementation reference. Without column metadata, standalone data uses `[row, column, numericValue]`.

Example:

```js
generateCustomVisual(container, [
  [2025, 'Jan', 3.4], [2025, 'Feb', -1.2],
  [2024, 'Jan', 2.5], [2024, 'Feb', null]
], {
  customSettings: { columnAxis: 'Top', rowAxis: 'Right', totalPosition: 'First', valueFormat: 'Percent points' }
});
```

Titles and labels use DOM text nodes. Rendering stays inside the supplied container; multiple chart instances are supported. **Custom → Advanced → Drill down** controls the visual's mouse and keyboard drill interactions and defaults to Off. Disabled cells have no button role, keyboard focus, or drill handlers. Saved false values (boolean, string, or numeric) stay disabled on partial/empty refreshes and recreated containers when supplied by Zoho. Previously rendered cells cannot trigger stale drill handlers after disabling. When explicitly enabled, non-missing data cells open the standard Zoho interaction menu if its action API is available. Aggregates and totals never have drill actions. The legacy custom setting `Drill` is supported when the new setting is absent.

This custom switch controls the plugin's invocation of Zoho's interaction API; it does not write or reset Zoho's native General/Drill checkbox, dashboard permissions, or report metadata. If the native checkbox itself visibly changes after saving, that separate persistence issue needs the affected report and live Zoho verification. Disabling this custom switch prevents the heat map from invoking drill actions regardless of that checkbox's display.

The renderer needs no external scripts or network requests. It uses Zoho's theme background and the configured fonts and gradient for the chart. Print/PDF/image export behavior must be verified in the target Zoho account.

## Build and verify

```sh
python3 build.py
python3 validate_manifest.py
python3 -m unittest discover -s tests -p 'test_*.py'
node --test tests/model.test.js
node tests/browser.cjs
```

The browser check requires Playwright and Chromium (or set `CHROMIUM_PATH`). No dependencies are needed for the plugin or demo. Open `dist/seasonality-demo.html` directly in a browser to try the settings offline. Its data is deterministic and synthetic; it is not BRK-B data. The demo uses epoch timestamps for both dimensions and includes a partial latest year. “Zoho formatting preview” simulates native title metadata, short/long labels, and RGBA palette arrays.

The build validates the manifest and the actual upload ZIP before completing. It checks setting labels and IDs (maximum 25 characters), group arrays, control types, default values, options, required files, and allowed ZIP contents. Grouped settings are supported: when an item violates the grouped schema, Zoho may also report “object found, array expected” from the alternative flat-array schema. See [Zoho's manifest syntax reference](https://github.com/zoho/analytics-mcp-server/blob/main/skills/custom-visual-zoho-analytics/references/manifest-syntax.md).

Validation covers six Python upload-regression checks, 20 model/manifest tests, and browser checks for 24 layouts, year/month timestamps, RGBA palette arrays, continuous/stepped multicolor gradients, native title metadata on recreated containers, title retention during empty refreshes, direct font edits, label visibility, equal demo field widths, and mobile overflow. Drill checks cover Off by default, mouse/Enter/Space activation only when enabled, false after empty/partial refreshes and serialized-settings reloads, stale handlers, legacy Off after On, re-enabling, and unavailable host APIs. Saving and reopening an actual report, native Palette behavior, dashboard filtering, and exports still require a smoke test inside Zoho Analytics; these have not been verified in a live account.
