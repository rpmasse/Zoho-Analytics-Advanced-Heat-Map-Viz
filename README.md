# Seasonality Heat Map for Zoho Analytics

A dependency-free custom visualization inspired by the supplied Yahoo Finance seasonality screenshot. This repository produces an uploadable Zoho plugin and a standalone interactive demo. It does not fetch Yahoo prices or connect to a Zoho workspace.

## Install

Zoho's current documentation lists Custom Visualizations as an **Enterprise** feature; an **Account or Organization Admin** must upload a plugin.

1. Upload `dist/seasonality-heatmap-zoho.zip` in the chart builder → **Custom Visuals → My Visuals → Add Visuals**, or **Organization Settings → Custom Extensions → Visuals → Upload Visuals**.
2. Select **Seasonality Heat Map**.
3. Map one categorical field to **Rows**, another to **Columns**, and one numeric measure to **Value**. For seasonality, use Year, Month, and Monthly Return. Use month names or month numbers, rather than full dates. Select the Zoho measure aggregation that gives the intended value for each year/month pair.
4. Generate the graph. Open **Settings → Custom** to configure the chart.

See [Zoho's official custom visualization documentation](https://www.zoho.com/analytics/help/creating-reports/custom-visualizations.html).

## Controls

- Place the column labels at the top or bottom and the row labels at the left or right. Swap rows and columns to put either dimension on either axis.
- Hide the total column or show it first/last among data columns. Its title is editable.
- Enable one of each summary: average, median, sum, and positive/negative counts. Each has an editable title. Summaries stay above data rows, even with bottom column labels. Their fixed order is positive/negative, average, median, sum.
- Calendar column order recognizes English month names and numbers 1–12; other categories sort naturally. Row order and source order are configurable.
- Choose number formatting, decimal places, colors, legend visibility, and compact row height.

## Calculation rules

- Every summary operates on the **displayed cell values** in its column after Zoho filters and aggregation. Average is an unweighted average of cells. An average of pre-aggregated averages is not a weighted record-level mean. Median is the median of cells, not underlying records.
- Missing or null values are excluded. Numeric zero is included in average, median, and sum, and counted separately from positive/negative. An entirely missing column displays `—`, including its counts. Missing categories absent from the dataset are not invented.
- Positive/negative shows counts of values strictly above/below zero. Its tooltip also reports zero and non-missing counts. It does not add a win-rate row.
- Total **Sum** adds non-missing displayed cells. Total **Compound return** computes `product(1 + return) - 1`; percentage-point inputs are divided by 100 first. For example, +10% followed by −10% gives a −1% compounded total and a 0% sum.
- **Percent points** means `5` displays as `+5.00%`. **Percent fraction** means `0.05` displays as `+5.00%`. Choose this explicitly to match the raw values Zoho passes. Compound return is available only for these formats and rejects losses below −100%.
- **Only total complete rows** requires a value for every displayed column. It does not require 12 months if fewer than 12 columns exist in the filtered data. Otherwise partial totals use available cells.
- Summaries in the total column summarize the row totals. The sum summary always adds values, including when the total column uses compounding. Summaries never include other summary rows.
- Duplicate row/column pairs produce a visible error by default. Alternatively merge them using Sum or Average; all-null duplicates remain missing. Prefer aggregating in Zoho. Interaction menus are disabled for merged cells because they no longer represent one source point.
- Cell colors use a symmetric range centered on zero; totals use their own range. Cell text, signs, and counts provide information beyond color.
- Swapping axes happens before totals and summaries are computed. Totals consequently summarize the newly displayed rows.

## Input contract

`generateCustomVisual(container, data, metaData)` follows Zoho's documented custom visualization API. `data` is an array of raw row arrays, not formatted strings. Mapping uses `metaData.columns[].dropBoxName` and zero-based `dataindex`; configurable values come from `metaData.customSettings`. Utility and interaction API column indices are one-based. Without column metadata, standalone data uses `[row, column, numericValue]`.

Example:

```js
generateCustomVisual(container, [
  [2025, 'Jan', 3.4], [2025, 'Feb', -1.2],
  [2024, 'Jan', 2.5], [2024, 'Feb', null]
], {
  customSettings: { columnAxis: 'Top', rowAxis: 'Right', totalPosition: 'First' }
});
```

Titles and labels use DOM text nodes. Rendering stays inside the supplied container; multiple chart instances are supported. Standard Zoho interaction menus are attached to non-missing data cells when its action API is available. Aggregates and totals have no drill actions. The renderer needs no external scripts or network requests. It uses Zoho theme colors for labels/background and the configured diverging colors for cells. Print/PDF/image export behavior must be verified in the target Zoho account.

## Build and verify

```sh
python3 build.py
node --test tests/model.test.js
node tests/browser.cjs
```

The browser check requires Playwright and its Chromium browser. No dependencies are needed for the plugin or demo. Open `dist/seasonality-demo.html` directly in a browser to try the settings offline. Its data is deterministic and synthetic; it is not BRK-B data. The demo includes a partial latest year to exercise missing values.

Validation covers local calculations and the rendering contract in a browser. Uploading, saving settings, dashboard filtering, and exports require a final smoke test inside Zoho Analytics; these have not been tested against a live account.
