const data = [
 ['ice-plant','Operating cost','min','Compressors ordered',[220,150,98],[187,155,115],'Peak cooling load','The purchase order becomes noncancelable on Friday. Measured peak load will arrive next month.'],
 ['hospital-stock','Annual cost','min','Safety stock pallets',[81,111,171],[69,105,196],'Ward demand','Purchasing can revise the next order every week. The current order cannot change.'],
 ['gallery-lease','Contribution','max','Units leased',[-40,80,215],[-12,57,103],'Advance bookings','The lease slot expires on Tuesday. Full bookings will be observed after the opening.'],
 ['pulp-dryer','Operating income','max','Dryers purchased',[30,123,292],[46,94,221],'Paper orders','The equipment has already been installed. Shift allocations can still be reviewed monthly.'],
 ['meter-route','Operating cost','min','Route blocks',[102,101,99],[101,101,99],'Meter visits','Dispatch publishes next week’s assignments this afternoon.'],
 ['battery-lines','Contribution','max','Lines reserved',[20,121,220],null,'Signed orders',''],
 ['fuel-policy','Annual cost','min','Supply tranches',[212,151,87],[181,156,105],'Spot price','Spot prices are observed daily. New tranches can be contracted each month.'],
 ['repair-contract','Contribution','max','Support packages',[48,122,182],[56,119,153],'Renewals','The existing service contract remains binding. Renewal scope can be reviewed in six months.'],
];
export const cases = data.map(([id,objective,direction,variable,original,alternative,uncertainty,businessContext]) => ({
 id,businessContext,facts:{objective,direction,format:'',zeroIsMeaningful:false,reference:'Planning',
 outcomes:['Stress','Planning','Opportunity'].map((scenario,i)=>({scenario,original:original[i],...(alternative&&{alternative:alternative[i]})})),
 decision:[{variable,original:12,...(alternative&&{alternative:8}),format:''}],
 alternative:alternative?{range:[Math.min(...alternative),Math.max(...alternative)]}:null,
 sensitivity:{variable:uncertainty,range:[40,120],inputFormat:'',spread:Math.max(...original)-Math.min(...original),
 crossings:[],flat:null}},
}));
