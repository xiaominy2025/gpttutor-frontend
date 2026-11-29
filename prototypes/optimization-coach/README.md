# Optimization Coach

The local prototype maps a supported Excel economic model to an objective, decision variables and constraints, then solves and explains the result. Project files preserve configuration and confirmed workbook corrections.

- [Reusable analytical workspace design and implementation reference](docs/ANALYTICAL_WORKSPACE_REFERENCE.md)
- [Advisor evaluation and evidence](advisor-eval/README.md)
- [Development and acceptance tracking](https://github.com/xiaominy2025/gpttutor-frontend/issues/28)

From this folder use `npm.cmd ci`, then `npm.cmd run dev` for the loopback preview. Run `npm.cmd test` and `npm.cmd run build` for local checks. Set `OPTIMIZATION_BENCHMARKS` to the directory containing the three benchmark XLSX files to include the workbook-backed regressions.
