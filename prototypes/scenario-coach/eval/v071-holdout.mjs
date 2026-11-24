const data = [
 ['orchard-storage','Contribution','max','Cold rooms',[42,135,282],[61,161,256],'Committed harvest volume','Fruit quality must be maintained. Reservations are cancellable before harvest.'],
 ['district-heat','Annual cost','min','Boilers enabled',[260,155,96],[219,150,94],'Occupied floor area','Keep heating service available during commissioning.'],
 ['clinic-roster','Operating cost','min','Shift blocks',[101,100,99],[100,100,99],'Walk-in arrivals','Managers have one afternoon for validation and need to publish the roster.'],
 ['solar-lease','Net present value','max','Sites leased',[-240,92,210],[-112,71,175],'Signed offtake volume','Lease commitments cannot change after signature. Preserve borrowing capacity.'],
 ['laundry-volume','Operating cost','min','Lines enabled',[412,275,156],null,'Weekly load','Service quality must hold during seasonal peaks.'],
 ['water-pump','Energy cost','min','Pump banks',[190,144,112],[165,139,119],'Water draw','Pressure service is mandatory. Pump support cannot be assumed.'],
 ['container-yard','Contribution','max','Handling lanes',[80,175,301],[91,181,270],'Booked cargo','Track both cargo bookings and truck turnaround.'],
 ['software-support','Contribution','max','Support term',[65,128,192],[81,125,130],'Renewal demand','Customer response to changed coverage is unmeasured.'],
];
export const cases = data.map(([id,objective,direction,variable,original,alternative,uncertainty,businessContext]) => ({
 id,businessContext,facts:{objective,direction,format:'',zeroIsMeaningful:false,reference:'Planning',
 outcomes:['Stress','Planning','Opportunity'].map((scenario,i)=>({scenario,original:original[i],...(alternative&&{alternative:alternative[i]})})),
 decision:[{variable,original:12,...(alternative&&{alternative:8}),format:''}],
 alternative:alternative?{range:[Math.min(...alternative),Math.max(...alternative)]}:null,
 sensitivity:{variable:uncertainty,range:[40,120],inputFormat:'',spread:Math.max(...original)-Math.min(...original),
 crossings:[],flat:null,...(id==='container-yard'&&{nextSpread:170,dominant:false}),...(id==='orchard-storage'&&{flat:[90,120]})}},
}));



for (const row of cases) {
 if (row.id === 'container-yard') row.nextUncertainty = 'Truck turnaround';
}
