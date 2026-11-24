const data = [
 ['regional-clinic','Operating cost','min','Evening teams',[242,174,128],[186,182,136],'Referral mix','The staffing agreement is fixed for one year. Protect access to urgent appointments.'],
 ['book-distributor','Contribution','max','Distribution depots',[-70,126,271],[-110,153,435],'Advance orders','A competitor is withdrawing from two regions.'],
 ['tool-warranty','Contribution','max','Warranty duration',[44,117,188],[65,115,137],'Warranty claims','Customer response to the terms has not been measured.'],
 ['hotel-contract','Net present value','max','Room blocks',[-265,144,290],[-123,120,185],'Group reservations','Capital reserves are limited and the contract cannot be reduced after signing.'],
 ['treatment-filters','Annual cost','min','Filters in service',[249,188,130],null,'Influent volume',''],
 ['label-printer','Operating cost','min','Print runs',[59,58,57],[60,58,57],'Job size','The team has little time for more analysis.'],
 ['wholesale-quota','Operating income','max','Order quota',[15,130,242],[47,136,212],'Renewals','Protect customer access and limit handling workload.'],
 ['freight-terminal','Annual cost','min','Gates assigned',[330,192,148],[244,177,165],'Truck arrivals','Both queue times and maintenance downtime matter.'],
];
export const cases = data.map(([id,objective,direction,variable,original,alternative,uncertainty,businessContext]) => ({
 id,businessContext,facts:{objective,direction,format:'',zeroIsMeaningful:false,reference:'Planning',
 outcomes:['Stress','Planning','Opportunity'].map((scenario,i)=>({scenario,original:original[i],...(alternative&&{alternative:alternative[i]})})),
 decision:[{variable,original:12,...(alternative&&{alternative:8}),format:''}],
 alternative:alternative?{range:[Math.min(...alternative),Math.max(...alternative)]}:null,
 sensitivity:{variable:uncertainty,range:[40,120],inputFormat:'',spread:Math.max(...original)-Math.min(...original),
 crossings:[],flat:null,...(id==='container-yard'&&{nextSpread:170})}},
}));

