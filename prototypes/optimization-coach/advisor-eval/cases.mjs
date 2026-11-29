// Synthetic one-variable LPs and a production-style integer LP. Values are fictional.
const limit=(name)=>({name,kind:'constraint'});
const staff=limit('Assembly hours');
const line=limit('Line throughput');
const bay=limit('Packing bays');
const point=(fraction,gain,objective)=>({fraction,gain,objective});
const make=(id,question,evidence,direction='maximize',objective='Operating margin')=>({
  id, request:{managementObjective:question,direction,objective,evidence:{originalFeasible:true,hasDiscreteDecisions:false,
    originalCalculatedObjective:80,optimalObjective:100,improvement:20,classification:'unclear',...evidence}},
});
export const cases=[
  // Max 10x; x<=10, original x=12.
  make('infeasible','How should we restore a workable dispatch plan?',{
    originalFeasible:false,originalCalculatedObjective:120,improvement:null,classification:'single',primary:bay,
    violations:[{...bay,relation:'<=',amount:2}],bestIndividual:point(.1,10,110),illustrative:bay}),
  // Max 10x; x<=10, original x=10.
  make('already-optimal','Should I keep our current packing schedule?',{
    originalCalculatedObjective:100,improvement:0,classification:'single',primary:bay,illustrative:bay,bestIndividual:point(.1,10,110)}),
  // Max 10x; x<=10 and x<=30, original x=8.
  make('single','Would leasing another packing bay help us fill orders?',{
    classification:'single',primary:bay,economic:[bay],illustrative:bay,bestIndividual:point(.1,10,110)}),
  // Max 100,000x; x integer, x<=20 (staff), x<=21 (line), original x=22.
  // Staff alone +5% allows x=21. Both +20% allow x=24.
  make('interacting','Which operating assets should we assess to improve profitability?',{
    originalFeasible:false,originalCalculatedObjective:2200000,optimalObjective:2000000,improvement:null,
    violations:[{...staff,relation:'<=',amount:2},{...line,relation:'<=',amount:1}],
    classification:'multiple',hasDiscreteDecisions:true,economic:[staff,line],illustrative:staff,coordinatedGroup:[staff,line],
    bestIndividual:point(.05,100000,2100000),bestCoordinated:{...point(.2,400000,2400000),individualGain:100000}}),
  // Max 10x; x<=10 and a constant required inspection 1<=1.
  make('irrelevant-binding','Should we fund more inspections or expand packing capacity?',{
    classification:'single',primary:bay,economic:[bay],currentConditions:[{...limit('Inspection requirement'),binding:true}],
    illustrative:bay,bestIndividual:point(.1,10,110)}),
  // Max 10x; integer x<=10. Gains are zero at +5%, and 10 at +10%.
  make('plateau','Would a small addition pay off, or should we wait?',{
    classification:'single',hasDiscreteDecisions:true,primary:bay,illustrative:bay,individualSamples:[point(.05,0,100),point(.1,10,110)],
    bestIndividual:point(.1,10,110)}),
  // Min 10x, x>=10, original x=12; relax minimum to 9.
  make('minimize','Should we renegotiate the minimum purchase to reduce costs?',{
    originalCalculatedObjective:120,improvement:20,classification:'single',primary:limit('Purchase minimum'),
    illustrative:limit('Purchase minimum'),bestIndividual:point(.1,10,90)},'minimize','Purchasing cost'),
  // Max 100, independent of x, x<=10. No change can improve the objective.
  make('unclear','Which resource should we investigate before making capital commitments?',{
    originalCalculatedObjective:100,improvement:0,classification:'unclear',economic:[]}),
];
