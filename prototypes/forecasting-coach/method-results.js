import { forecast, linearFit, movingAverage, movingWindows, planningScenarios } from "./engine.js";
import { regressionEvidence } from "./trend-evidence.js";

export const worksheetNames = Object.freeze({ moving: "Moving Average", trend: "Linear Regression", seasonal: "Seasonal Forecasting" });

export function calculateRun(context, { method, approach, horizon, window, unit }) {
  const { points, cadence } = context;
  if (points.length < 3 || (method === "seasonal" &&
      (cadence !== "monthly" || points.length < 24 || points.some(point => point.value <= 0)))) {
    throw Error("The selected series cannot support this forecast method.");
  }
  const windowComparison = movingWindows(points.map(point => point.value), window ?? undefined);
  if (method === "moving" && !windowComparison.candidates.some(candidate => candidate.window === window)) {
    throw Error("The selected moving-average window is unavailable.");
  }
  const analysis = forecast(points, cadence, horizon, window ?? Infinity, method === "seasonal",
    { student: true, method, windowEvaluationSize: windowComparison.evaluationSize });
  if (!analysis.predictions[method]?.every(Number.isFinite)) throw Error("Forecast results are not finite.");
  const stats = method === "trend" ? regressionEvidence(points) : null;
  const fit = method === "moving" ? null : linearFit(points);
  const fitted = fit && points.map(({ time }) => fit.predict(time) *
    (method === "seasonal" ? analysis.factors[time.getUTCMonth()].factor : 1));
  return { ...context, analysis, method, approach, horizon, window, unit, windowComparison, stats, fitted };
}

export function methodWorksheet(run) {
  const { points, analysis, method, window, fitted, headings } = run;
  const historyColumns = method === "moving" ? ["Trailing average forecast"] :
    method === "trend" ? ["In-sample fit", "Residual (actual − fit)"] : ["Seasonal index", "In-sample seasonal fit"];
  const values = analysis.predictions[method];
  const planning = planningScenarios(values, analysis.leadScores ?? []);
  const hasPlanning = planning.some(Boolean);
  const headers = [headings.time, headings.target + " · actual", ...historyColumns, "Future forecast (base)",
    ...(hasPlanning ? ["Illustrative low", "Illustrative high"] : [])];
  const blank = historyColumns.map(() => null);
  const rows = points.map(({ time, value }, i) => {
    const detail = method === "moving" ? [i < window ? null :
      movingAverage(points.slice(i - window, i).map(point => point.value), window, 1)[0]] :
      method === "trend" ? [fitted[i], value - fitted[i]] : [analysis.factors[time.getUTCMonth()].factor, fitted[i]];
    return [time, value, ...detail];
  });
  analysis.future.forEach((time, i) => rows.push([time, null, ...blank, values[i],
    ...(hasPlanning ? [planning[i]?.low ?? null, planning[i]?.high ?? null] : [])]));
  return { headers, rows, forecastColumn: 2 + historyColumns.length, hasPlanning };
}
