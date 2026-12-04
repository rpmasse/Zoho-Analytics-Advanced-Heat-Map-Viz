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

Use the existing visual's **Update** action under **Organization Settings → Custom Extensions → Visuals**, and upload the new `dist/seasonality-heatmap-zoho.zip`. Keep the existing visual rather than creating another copy. Existing title setting IDs are retained. The old “Calendar / ascending” option migrates to Ascending, and removed Source order migrates to Ascending for columns / Descending for rows. Existing custom endpoint colors are retained when no explicit color source is saved.

## Controls

| Menu under Settings → Custom | Controls |
| --- | --- |
| Format | Chart font: Default or Custom; family, size, regular/bold/italic/bold italic, color |
| Axes | Row/column dimension title overrides, axis sides, transpose, Ascending/Descending order, Show data labels, Data Label formatting, decimals, compact rows |
| Advanced | All total-column controls, all four summary toggles and titles, and an independent font style for totals and summaries |
| Palette | Zoho palette or Custom colors, positive fallback color, negative color, legend visibility |

- Place the column labels at the top or bottom and the row labels at the left or right. Swap rows and columns to put either dimension on either axis.
- Hide the total column or show it first/last among data columns. Its title is editable.
- Enable one of each summary: average, median, sum, and positive/negative counts. Each has an editable title. Summaries stay above data rows, even with bottom column labels. Their fixed order is positive/negative, average, median, sum.
- Ascending/Descending sorting recognizes exact English month names and numbers 1–12; other categories sort naturally. Date buckets sort by the original date value. Sorting never replaces dimension values with invented labels or sequence numbers.
- **Show data labels** hides the numeric labels in data cells, including totals, while preserving colors, tooltips, accessible values, and the summary rows.
- **Data Label → Zoho column format** (the default) uses Zoho's numeric formatter. Set decimal places in Zoho's Format controls in this mode. The plugin's decimals setting applies to Number, Percent points, and Percent fraction.
- **Advanced font → Custom** applies to all total headers/cells and all summary labels/values. **Default** uses the chart's font settings. In the demo, fields have consistent full widths and font inputs are disabled until Custom is selected. The plugin manifest does not control the width or disabled state of Zoho's own settings widgets.

## Native formatting and API boundaries

Both dimension axes call `ZAViz_Utils.getFormattedValue()` with the original dimension value and the appropriate one-based **utility column index**. Zoho's short/long dimension formatting can therefore change displayed labels without changing the pivot keys, ordering, or raw drill-through values. If the formatter is unavailable or returns an unchanged timestamp, YEAR/MONTH/QUARTER date buckets have a UTC date fallback. For example, a YEAR value of `1767225600000` renders as `2026`. Other numeric identifiers are never guessed to be dates.

The renderer reads the current `metaData.columns[].columnname` for automatic dimension titles. Explicit titles under **Custom → Axes** and **Custom → Advanced** take precedence. Blank Advanced titles are preserved. During refreshes that omit some custom settings, the renderer retains the settings already received for that container. An explicit empty settings object resets to defaults. A saved report must still pass its saved `customSettings` when reopened; the plugin does not modify Zoho's report metadata or store settings in browser storage.

Zoho's documented API exposes `fontColor`, `backgroundColor`, and a single palette `legendColor`. In **Zoho palette** mode the latter drives the positive heat-map endpoint, the legend, and positive summary text; the negative endpoint remains the configured negative color. The renderer reads the palette accent on every render. If Zoho supplies no valid accent, the positive fallback is used. **Custom colors** uses the two selected endpoints regardless of the native accent. This is not a full import of every color in Zoho's native palette.

The public manifest only defines controls under **Custom**; it does not document a way to place plugin controls inside Zoho's native Palette panel or read its native font popup settings. The supported fallback is **Custom → Palette** and **Custom → Format / Advanced**. Native font controls and native dimension-title overrides that are not supplied in the documented metadata cannot be guaranteed to affect this visual. See [Zoho's API and settings documentation](https://www.zoho.com/analytics/help/creating-reports/custom-visualizations.html).

## Calculation rules

- Every summary operates on the **displayed cell values** in its column after Zoho filters and aggregation. Average is an unweighted average of cells. An average of pre-aggregated averages is not a weighted record-level mean. Median is the median of cells, not underlying records.
- Missing or null values are excluded. Numeric zero is included in average, median, and sum, and counted separately from positive/negative. An entirely missing column displays `—`, including its counts. Missing categories absent from the dataset are not invented.
- Positive/negative shows counts of values strictly above/below zero. Its tooltip also reports zero and non-missing counts. It does not add a win-rate row.
- Total **Sum** adds non-missing displayed cells. Total **Compound return** computes `product(1 + return) - 1`; percentage-point inputs are divided by 100 first. For example, +10% followed by −10% gives a −1% compounded total and a 0% sum.
- **Percent points** means `5` displays as `+5.00%`. **Percent fraction** means `0.05` displays as `+5.00%`. Choose this explicitly to match the raw values Zoho passes. Compound return is available only for these formats and rejects losses below −100%.
- **Only total complete rows** requires a value for every displayed column. It does not require 12 months if fewer than 12 columns exist in the filtered data. Otherwise partial totals use available cells.
- Summaries in the total column summarize the row totals. The sum summary always adds values, including when the total column uses compounding. Summaries never include other summary rows.
- Duplicate row/column pairs produce a visible error. Aggregate the Value measure by the two dimensions in Zoho. The duplicate-cell option and its client-side merge behavior have been removed.
- Cell colors use a symmetric range centered on zero; totals use their own range. Cell text, signs, and counts provide information beyond color.
- Swapping axes happens before totals and summaries are computed. Totals consequently summarize the newly displayed rows.

## Input contract

`generateCustomVisual(container, data, metaData)` follows Zoho's documented custom visualization API. `data` is an array of raw row arrays, not formatted strings. Mapping uses `metaData.columns[].dropBoxName` and zero-based `dataindex`; configurable values come from `metaData.customSettings`. Utility and interaction API column indices are one-based and follow the metadata/drop order, independently of a mapped data position. Without column metadata, standalone data uses `[row, column, numericValue]`.

Example:

```js
generateCustomVisual(container, [
  [2025, 'Jan', 3.4], [2025, 'Feb', -1.2],
  [2024, 'Jan', 2.5], [2024, 'Feb', null]
], {
  customSettings: { columnAxis: 'Top', rowAxis: 'Right', totalPosition: 'First', valueFormat: 'Percent points' }
});
```

Titles and labels use DOM text nodes. Rendering stays inside the supplied container; multiple chart instances are supported. Standard Zoho interaction menus are attached to non-missing data cells when its action API is available. Aggregates and totals have no drill actions. The renderer needs no external scripts or network requests. It uses Zoho theme colors for labels/background and the configured diverging colors for cells. Print/PDF/image export behavior must be verified in the target Zoho account.

## Build and verify

```sh
python3 build.py
python3 validate_manifest.py
python3 -m unittest discover -s tests -p 'test_*.py'
node --test tests/model.test.js
node tests/browser.cjs
```

The browser check requires Playwright and Chromium (or set `CHROMIUM_PATH`). No dependencies are needed for the plugin or demo. Open `dist/seasonality-demo.html` directly in a browser to try the settings offline. Its data is deterministic and synthetic; it is not BRK-B data. The demo uses epoch timestamps for both dimensions and includes a partial latest year. “Zoho formatting preview” simulates the native formatter's short/long labels and palette accent.

The build validates the manifest and the actual upload ZIP before completing. It checks setting labels and IDs (maximum 25 characters), group arrays, control types, default values, options, required files, and allowed ZIP contents. Grouped settings are supported: when an item violates the grouped schema, Zoho may also report “object found, array expected” from the alternative flat-array schema. See [Zoho's manifest syntax reference](https://github.com/zoho/analytics-mcp-server/blob/main/skills/custom-visual-zoho-analytics/references/manifest-syntax.md).

Validation covers six Python upload-regression checks, 14 model/manifest tests, and browser checks for 24 layouts, year/month timestamps, native formatter and palette simulations, title retention during refreshes and serialized-setting roundtrips, chart/Advanced font styles, label visibility, equal demo field widths, interactions, and mobile overflow. Saving and reopening a report, actual Palette behavior, dashboard filtering, and exports still require a smoke test inside Zoho Analytics; these have not been verified in a live account.
