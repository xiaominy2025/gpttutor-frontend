# Optimization Advisor local evaluation

## Economic meaning and investment judgment

The prior prompt explicitly permitted qualitative advice, and live results sometimes repeated broad trial statuses instead of citing the difference in economic outcomes. The revised investment brief supplies a verified economic reference when there is a matched comparison or a focused opportunity with spare capacity. Validation rejects omission in those cases and safely substitutes the verified comparison if the provider echoes its exact qualitative description. The deterministic fallback also reports measured gains.

The real Simple LP workbook remained local. The benchmark test verifies that the earlier labor-only result near 1.01% was approximately 360K. The matched 8% comparison reports approximately 4.80M in additional modeled profit with coordinated relief versus approximately 360K for labor alone. The gains share a modeled reference and tested percentage, and do not establish comparable investment returns.

The baseline and revised prompts were compared with two fictional production cases and a procurement case. Both final production drafts passed the economic evidence check. The coordinated draft paraphrased the supplied fact description, so the validator resolved it into the actual matched comparison. It evaluated combined staffing and flow changes, with equipment upgrades conditional on the pilot, and included capital, maintenance and downtime. The single case compared process changes, shifts and tooling against actual spare capacity. The live single draft repeated infeasibility adjacent to its marker. The final replay removed that repetition and kept the verified profit and utilization evidence. It still uses an introductory qualitative phrase before the numerical opportunity. The procurement case correctly compared commercial terms and total purchasing cost, although one draft added an unnecessary reference to capital.

### Final fictional coordinated case

Prioritize a low-capital pilot that tests coordinated relief of assembly hours and line throughput against targeted fixes for each constraint; defer major equipment spending until operating gains are demonstrated. First establish a feasible baseline, since the starting case violates both limits.

At the same 8% tested relaxation, the modeled profit gain was 320K with coordinated relief across Assembly hours and Line throughput, versus 40.0K with relief of Assembly hours alone. The modeled gains are opportunities to test, not proof of realized profit or a ceiling on improvement.

Compare line balancing and scheduling changes with temporary assembly coverage, such as overtime or an added shift; assess whether a combined staffing-and-flow change could ease both bottlenecks. These options avoid major capital but may add recurring labor costs and disrupt operations. Consider equipment upgrades only if the pilot shows that process and staffing changes are insufficient, and account for capital, installation downtime, and ongoing maintenance. Track saleable throughput, assembly hours, labor and other recurring costs, quality, downtime, and net profit against the feasible baseline before committing capital.

### Final fictional single case, replayed through the final normalization

Prioritize reducing assembly hours and using existing line throughput before expanding capacity. The original plan is infeasible because Assembly hours was exceeded by 7.2.

A positive modeled gain was verified from easing that constraint, and unused line throughput could take up work once it is relieved. With about 30% of Line throughput unused in the optimized plan, the 8% test of Assembly hours alone improved the modeled outcome by 320K. This favors a low-cost pilot before committing to automation or added capacity; the tested gain is an operating opportunity, not proof of realized profit. Use the feasible operating baseline under existing constraints as the comparator. Under current constraints, the maximum achievable production profit is 4.00M.

Compare process changes and cross-training (low capital, some disruption) with overtime or an added shift (quick to test, recurring labor cost) and targeted tooling or automation (higher capital, installation disruption). A single intervention may reduce assembly hours and unlock the unused throughput, but no separate second bottleneck is established. Measure assembly hours per unit, output, quality and rework, and incremental labor and capital costs; calculate realized profit against the baseline before proceeding.

## Autonomous communication evaluation

The comparison uses seven fictional cases. The baseline is commit `ccbc00238a86457b12b9dfb68c396f0900c8fe48`. Raw drafts and resolved sections can be inspected with `node advisor-eval/live.mjs --baseline` or `--revised`. This runner is for fictional fixtures only.

The baseline coordinated response said the original plan violated both limits immediately before the feasibility marker. It also introduced the operating baseline immediately before the marker that stated it. Expansion exposed each repetition. The JSX renderer only rendered the resulting paragraphs and supplied no additional statements. The baseline browser request also included the deterministic insights and decision rows alongside the structured evidence. The revised browser request excludes these fields, and the provider receives a concise qualitative brief that distinguishes a tested gain from an open-ended experiment. Verified numbers remain local and available via optional markers. The matched comparison and the single-bottleneck opportunity each have a combined marker, so the provider can cite one grounded sentence without restating its component facts.

### Factual and editorial review

- **Production, interacting limits.** Baseline passed the guard but repeated infeasibility and the baseline. A first revision wrongly equated no established transition with no tested gain. Trial status now states the gain separately. Later drafts exposed redundant comparison markers and an invented marker. The final live draft passed, framed a coordinated pilot against an assembly-only alternative, identified the integration trade-off, and ended with realized profit as a decision criterion. It omitted exact modeled gains and the original violation while still identifying a feasible reference.
- **Production, single bottleneck.** Baseline rejected an unreferenced slack amount. The final live draft passed, deferred line-capacity expansion, compared setup and workforce changes against targeted equipment, and specified profit and throughput checks. It omitted the exact spare-capacity share and the original violation. An earlier accepted round used the verified share and tested gain but rendered them in a stand-alone evidence paragraph.
- **Lease a packing bay.** Baseline and first revision were incomplete. With the revised output allowance, the live response passed, distinguished orders filled from the modeled margin, and used incremental margin after lease and labor costs to decide whether to expand.
- **Small addition with a plateau.** Baseline was rejected for free-form percentages. The accepted revised draft deferred the smaller change and distinguished the larger tested opportunity. It still used several facts together in its opening.
- **Reduce purchasing cost.** Baseline failed fact-marker placement, and the first revision was incomplete. The accepted revision addressed the supplier minimum, concessions, and total cost at comparable output.
- **Capital commitments without a clear bottleneck.** Both baseline and revised drafts passed. The revised draft deferred selecting an asset and called for a resource-specific feasibility and margin comparison. It remained general because the evidence did not identify a resource.
- **No supplied objective.** Both baseline and revised drafts passed. The revised opening selected a targeted operating test rather than inventing a business objective. Its alternatives remained generic where no specific constraint was available.

All seven cases produced an accepted live draft in the later evaluation rounds. The two principal final drafts were accepted on dispatch. A single call is still used, with no automatic retries. The deterministic fallback remains available if a draft fails. These are representative observations rather than a guarantee of first-pass acceptance. Neither production draft included an unverified numerical or investment claim.

### Final coordinated response

Prioritize a coordinated pilot to relieve assembly-hour and line-throughput constraints, while comparing it with an assembly-only option. Both tested approaches produced a modeled profit gain, but the evidence does not establish that coordinated relief performs better in practice or that any gain has been realized.

Use a feasible operating baseline under the current constraints for comparison. Candidate changes include added assembly capacity through equipment or shift redesign, and line balancing or automation to raise throughput. Assembly-only relief may be simpler to implement, but could leave throughput as a limit; coordinated changes may address both constraints, with greater integration and disruption risk. Targeted workforce or scheduling changes can complement either investment.

Measure realized production profit against the feasible baseline during the pilot. Proceed to broader investment only if the gain is sustained in operations and justifies the implementation burden; otherwise defer expansion and revise the constraint-relief plan.

### Final single-bottleneck response

Prioritize easing the assembly-hours bottleneck, then put existing unused line throughput to work before expanding capacity. The modeled gain is a real operating opportunity, not evidence that a change has been implemented; use a feasible baseline under current constraints for comparison.

Start with line balancing, setup reduction, and cross-training or redeployment. These can free assembly hours with less capital commitment, but require engineering and training and may shift labor from other tasks. If those changes are insufficient, consider targeted assembly tooling, a parallel station, or automation; these add assembly capacity but require capital and may disrupt installation. Additional staffing or overtime can complement the changes, at recurring labor cost.

Track realized profit against the feasible baseline, alongside assembly hours and use of line throughput. Proceed with a process and workforce trial if it turns freed assembly time into profitable throughput; defer capital investment until the bottleneck persists, and expand targeted assembly capacity only if realized profit improves and assembly hours remain limiting.

## Final usability follow-up

The same two fictional production cases were evaluated again. The first drafts copied numeric sentences after their own captions, so the provider payload now advertises marker meanings without exposing prewritten sentences. Exact model evidence remains available. The coordinated draft passed the revised guard on dispatch. The single draft used verified markers as sentence fragments. It passed offline replay after narrowly normalizing baseline, tested opportunity and spare-capacity lead-ins. The guard still rejects unsupported numbers and a coordinated fact presented as an individual gain.

The single narrative leads with automation, equipment and redesign for the bottleneck, with workforce options as complements and spare downstream capacity as the reason to defer line expansion. The coordinated narrative centers investment on changes that benefit both resources. Both present a staged evaluation and avoid asserting payback. The coordinated draft is slightly longer and repeats the point that one constraint can still limit output. Generic fixture labels such as Assembly hours are retained when their precise resource meaning cannot be inferred from the label. The actual workbook was used only for local UI and deterministic checks.

### Coordinated case — actual accepted provider narrative

Prioritize investments that address assembly hours and line throughput together, rather than expanding only one resource. The original plan is infeasible because Assembly hours was exceeded by 7.2 and Line throughput was exceeded by 7. Under current constraints, the maximum achievable production profit is 4.00M. Use this feasible baseline—not the original plan—to evaluate expansion.

For assets, assess targeted assembly equipment, line automation, and process redesign for their ability to increase effective assembly capacity and throughput in tandem. At 2% relaxation, easing the constraint on Assembly hours alone improved the modeled outcome by 40.0K. At 8% relaxation, easing Assembly hours and Line throughput together improved the modeled outcome by 320K. The coordinated result makes a stronger case for testing interventions that relieve both limits; it does not establish that any particular asset will deliver that gain. Costs and implementation requirements are not provided, so compare options on capital needs, achievable capacity, integration risk, and disruption during rollout.

Extra capacity elsewhere cannot compensate if either assembly time or line throughput still constrains production. Targeted staffing, scheduling, or training changes may be lower-cost ways to recover assembly time or reduce line interruptions, and could be tested before capital spending. However, unless they improve both practical bottlenecks, they may leave the other constraint limiting output. Where one resource already has spare room, further investment in it alone is unlikely to help.

Stage any commitment: first measure whether a low-cost process or workforce trial improves both resources without harming quality or reliability; then compare that measured effect with the cost and risk of equipment or automation. Expand only if demonstrated, sustained throughput and assembly-capacity gains support the modeled profit opportunity.

### Single case — actual provider narrative after verified-marker normalization

The strategic choice is to add assembly capacity, not line throughput. The original plan is infeasible because Assembly hours was exceeded by 7.2. Under current constraints, the maximum achievable production profit is 4.00M.

A targeted increase in assembly hours is the clearest profit opportunity. At 8% relaxation, easing the constraint on Assembly hours alone improved the modeled outcome by 320K. Automation or assembly equipment could free operator time; process redesign may achieve this with less capital but less certain gains. Both carry implementation risk, and no cost estimates are provided to establish payback. Staffing adjustments, schedule balancing, or cross-training could be lower-cost complements or initial tests.

About 30% of Line throughput remains unused under the optimized plan. Investing solely to raise throughput is unlikely to help while assembly hours constrain production. Prioritize a pilot that demonstrably increases effective assembly capacity without creating quality, downtime, or staffing problems. Compare the measured gain and implementation cost across automation, redesign, and workforce options before committing further. Stage investment only if the pilot’s verified increase in saleable output supports an attractive profit improvement after its full operating and capital costs.

The OpenAI Responses API received only the eight fictional cases in `cases.mjs`. No workbook, workbook-derived evidence or owner-entered context was sent. Simple LP was checked locally against the existing independent solver benchmark and a focused rendering test for the feasible objective and both relaxation trials.

## Diagnosis

The original guard compared number strings against a set drawn from evidence, including formatted spellings. In the live fictional interacting case, it rejected the draft. Isolated replay verified that forms such as `2.0M`, `2.2M`, `2.1M` and `2.4M` failed while the equivalent forms with a trailing zero passed. The same guard accepted a different draft that stated the calculated objective of an infeasible plan. The exact rejected owner draft was unavailable.

The revised Advisor inserts complete statements bound to individual verified facts. It tolerates canonical copied statements, punctuation and common heading variations, and adjacent references to the same verified trial. It rejects unsupported quantitative text and checks for explicit contradictions in feasibility, bottleneck classification and investment certainty. An unusable response produces the labeled, deterministic summary in the workspace and report. Diagnostics include category and rule only.

## Live comparison

All eight baseline provider requests completed. The legacy guard accepted seven and rejected the interacting case. The final revised prompt also received eight completed responses. Seven passed on dispatch. The single-bottleneck draft repeated a verified percentage and passed offline replay after the adjacent-trial normalization change. No fallback content is included in the excerpts below.

- **Infeasible dispatch** — Correctly starts from restoring a feasible plan and compares rescheduling with capacity expansion. The revised draft omits the unavailable profit comparison, although it states infeasibility twice.
- **Already optimal** — Preserves the optimized schedule as the reference and frames changes to capacity as a separate economic decision.
- **Single bottleneck** — Focuses on packing bays and tests a lease against optimizing existing operations. The replayed draft ties lease expansion to demand, realized net margin and the risk of moving the bottleneck.
- **Interacting bottlenecks** — Distinguishes both trials from the feasible baseline, identifies the remaining constraint after isolated relief and asks for a staged trial. The wording still offers more general asset categories than the strongest baseline draft.
- **Economically irrelevant binding requirement** — Distinguishes the inspection requirement from the packing constraint and frames investment around the modeled economic limit.
- **Discrete plateau** — Treats the smaller capacity increase as potentially uneconomic when it produces no modeled gain and gives a staged decision.
- **Minimize purchasing cost** — Interprets both figures as reductions, and weighs a lower purchase minimum against supplier concessions, fees and supply risk.
- **No clear bottleneck** — Defers naming a limiting resource and asks for evidence of feasible economic benefit before committing capital.

These are representative outputs. Quantitative claims are resolved through verified statements. Free-form qualitative checks cover targeted contradictions and do not establish the truth of arbitrary operational claims.

## Actual revised provider excerpts

### Packing-bay lease

**Objectives**

Decide whether to lease another packing bay to fill more orders, using net operating margin after lease and operating costs as the criterion.

**Analysis**

The current plan is feasible, so first distinguish improving its operation from relaxing its limits. Packing bays are the single identified constraint, but that alone does not make leasing worthwhile; the trials show modeled gains, not net gains after lease costs.
Under the existing limits, optimization improved the modeled outcome by 20.
The best feasible modeled outcome is 100.
At 10% relaxation, easing Packing bays alone improved the modeled outcome by 10.
That trial does not establish a plateau or show what a full additional bay would achieve.

**Human Judgment**

Compare further optimizing the current plan with leasing capacity. Before committing, check demand, the lease and recurring costs, and whether another limit would prevent the extra bay from helping fill orders. If a short or staged commitment is available, consider expanding only when a pilot shows sustained additional contribution after costs and no new bottleneck undermines the gain. The decision depends on those checks.

### Coordinated assembly and throughput

**Objectives**

Choose which operating assets to assess for improving operating margin, and whether to optimize within current limits or consider changing them. The relevant test is whether a feasible operating improvement justifies its investment and recurring costs.

**Analysis**

The current plan must be made feasible before its modeled outcome can guide an operating decision.
The original plan is infeasible. Assembly hours: above the limit by 2. Line throughput: above the limit by 1.
The best feasible modeled outcome is a reference point, not proof that any asset investment will pay off.
The best feasible modeled outcome is 2.00M.
Assembly hours alone produced a modeled gain when relaxed, but that result does not make it the investment priority.
At 5% relaxation, easing Assembly hours alone improved the modeled outcome by 100K.
The joint trial indicates the limits may interact: relaxing both produced a larger modeled gain than relaxing assembly hours alone.
At 20% relaxation, easing Assembly hours and Line throughput together improved the modeled outcome by 400K.
Assess both assembly capacity and line throughput, and compare coordinated changes with operating improvements available under current limits. A binding constraint by itself is not an investment case.

**Human Judgment**

I would assess assembly hours and line throughput together, including whether operating changes could relieve either limit before adding capacity. Compare any feasible gain with capital and recurring costs, implementation risk, and the risk that easing one limit simply leaves the other as the obstacle. A staged commitment could begin with assessment or a limited operating trial; expand only if it demonstrates a repeatable margin improvement and a credible path to feasibility. The manager should decide whether the evidence justifies further commitment.

## Reproduction

The paid runner is `node advisor-eval/live.mjs` from the Optimization Coach directory. Use `--revised` and optional case IDs to run only selected revised cases. The runner uses the configured local Advisor model, which defaults to `gpt-6-luna`. Routine tests use injected responses and do not dispatch.

## Consolidated communication follow-up

The paired fictional production cases use the same investment question and model, with different line capacity. The previous three-section design was evaluated at the endpoint baseline. The coordinated response passed the guard and distinguished the trials, but repeated infeasibility and offered broad alternatives. The single response identified spare line capacity and advised against line investment, but the guard rejected its free-form percentage.

The initial holistic run also exposed a truncated response, and another draft used a colon before a verified fact and repeated infeasibility. The revised prompt calls for concision and describes practical bottlenecks explicitly. The bounded output allowance accommodates model reasoning. Normalization handles a narrow punctuation variant and an adjacent duplicate feasibility sentence while retaining verified trial ownership and rejecting unreferenced quantities. Both final provider responses passed on dispatch.

The final single-case response connects unused line capacity to a labor-first strategy and compares concrete actions with costs and risks. The final coordinated case interprets the two trials and gives a combined redesign as an option. It still contains a relatively generic sentence on capacity elsewhere, and the suggested pilot would need to verify its effect on both resources. Neither response establishes investment returns. The original Simple LP workbook remained local.

### Actual final provider narrative — interacting limits

The evidence shifts the choice from pursuing the original plan to first establishing a feasible operating baseline. The original plan violates its requirements (Assembly hours: above the limit by 7.2, Line throughput: above the limit by 7). Under current limits, the best feasible value for Production profit is 4.00M. Because Assembly hours and Line throughput interact, spare capacity elsewhere cannot be assumed to resolve either limiting resource; the evidence does not quantify available capacity elsewhere.

At 2% relaxation, easing Assembly hours alone improved the modeled outcome by 40.0K. At 8% relaxation, easing Assembly hours and Line throughput together improved the modeled outcome by 320K. These are modeled opportunities, not guaranteed returns. The larger joint gain supports investigating a coordinated fix, but the evidence provides no capital or recurring-cost estimates, so it cannot establish whether either option would pay back.

Possible actions include cross-training or shift adjustments to add assembly flexibility, and line balancing or targeted equipment changes to improve throughput. A combined process redesign could address both bottlenecks, though it may require more coordination and carry quality or disruption risks. Compare each option’s expected profit gain with investment, ongoing labor or maintenance costs, and implementation feasibility before committing. A reversible pilot of scheduling changes or cross-training could test whether both constraints ease in practice. Expand only if measured profit improvement is sustained, quality remains acceptable, and the incremental benefit exceeds total costs; the choice among these paths remains with management.

### Actual final provider narrative — single limit with spare capacity

The evidence shifts the choice away from broad line-throughput expansion and toward selectively increasing assembly capacity. The original plan violates its requirements (Assembly hours: above the limit by 7.2). Under current limits, the best feasible value for Production profit is 4.00M. This is the operating baseline against which any investment should be judged. Assembly hours are the limiting resource; spare line capacity cannot compensate for insufficient assembly time. About 30% of Line throughput remains unused under the optimized plan. A line-speed upgrade alone therefore appears unlikely to improve profit unless it also relieves assembly or supports a later capacity expansion.

A modest overtime or added-shift trial could increase assembly hours quickly, but brings recurring labor costs, staffing constraints and fatigue or quality risks. Cross-training and task rebalancing could raise effective assembly capacity with less capital, though benefits depend on training and workflow execution. Automation or tooling may reduce assembly time per unit, but requires capital and could create integration or downtime risks. At 8% relaxation, easing Assembly hours alone improved the modeled outcome by 320K. Treat this as a modeled opportunity, not a guaranteed return: compare realized gains with capital and recurring costs. A reversible trial of overtime or task rebalancing can test the opportunity; expand only if sustained performance justifies the full cost and operational risk. The manager should choose between these paths based on validated costs, feasibility and execution capacity.
