const data = [
 ['warehouse-freezers','Operating cost','min','Compressors ordered',[273,147,76],[211,168,99],'Peak cooling load','The purchase order becomes noncancelable on Friday. Measured peak load will arrive next month.'],
 ['pharmacy-buffer','Annual cost','min','Safety stock pallets',[75,109,188],[62,100,205],'Ward demand','Purchasing can revise the next order every week. The current order cannot change.'],
 ['terminal-concession','Contribution','max','Units leased',[-51,77,244],[-17,65,122],'Advance bookings','The lease slot expires on Tuesday. Full bookings will be observed after the opening.'],
 ['bottling-rig','Operating income','max','Dryers purchased',[41,107,272],[59,100,211],'Paper orders','The equipment has already been installed. Shift allocations can still be reviewed monthly.'],
 ['meter-route-review','Operating cost','min','Route blocks',[103,101,100],[102,101,100],'Meter visits','Dispatch publishes next week’s assignments this afternoon.'],
 ['assembly-reservation','Contribution','max','Lines reserved',[12,116,235],null,'Signed orders',''],
 ['freight-options','Annual cost','min','Supply tranches',[204,142,83],[161,155,107],'Spot price','Spot prices are observed daily. New tranches can be contracted each month.'],
 ['service-renewal','Contribution','max','Support packages',[40,129,195],[58,118,168],'Renewals','The existing service contract remains binding. Renewal scope can be reviewed in six months.'],
];
export const cases = data.map(([id,objective,direction,variable,original,alternative,uncertainty,businessContext]) => ({
 id,businessContext,facts:{objective,direction,format:'',zeroIsMeaningful:false,reference:'Planning',
 outcomes:['Stress','Planning','Opportunity'].map((scenario,i)=>({scenario,original:original[i],...(alternative&&{alternative:alternative[i]})})),
 decision:[{variable,original:12,...(alternative&&{alternative:8}),format:''}],
 alternative:alternative?{range:[Math.min(...alternative),Math.max(...alternative)]}:null,
 sensitivity:{variable:uncertainty,range:[40,120],inputFormat:'',spread:Math.max(...original)-Math.min(...original),
 crossings:[],flat:null}},
}));
