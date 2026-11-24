const data = [
 ['bioprocess-equipment','Operating cost','min','Cleaning equipment',[214,170,120],[172,177,128],'Cycle volume','The replacement must be installed during a single annual shutdown.'],
 ['bike-distribution','Contribution','max','Dealer commitments',[-95,170,281],[-130,196,422],'Dealer orders','The competitor is exiting. Preserve access to key dealers.'],
 ['microfilm','Processing cost','min','Operating shifts',[57,56,55],[57,56,54],'Batch arrivals','The team has little capacity for further analysis.'],
 ['ceramic-kiln','Net present value','max','Kilns committed',[-420,193,294],[-90,150,225],'Plant orders','Protect covenant headroom while preserving a viable expansion path.'],
 ['rental-contract','Annual margin','max','Rental term',[-25,70,111],[9,67,99],'Cancellations','Customer response to the renewal terms has not been measured.'],
 ['pumping-station','Energy cost','min','Pumps enabled',[172,131,108],null,'Demand peaks',''],
 ['retail-credit','Operating income','max','Credit limit',[19,135,260],[32,144,231],'Repeat sales','Collections workload must also be considered.'],
 ['container-yard','Annual cost','min','Coverage allocation',[310,180,130],[225,166,149],'Lead times','Both lead times and repositioning matter.'],
];
export const cases = data.map(([id,objective,direction,variable,original,alternative,uncertainty,businessContext]) => ({
 id,businessContext,facts:{objective,direction,format:'',zeroIsMeaningful:false,reference:'Planning',
 outcomes:['Stress','Planning','Opportunity'].map((scenario,i)=>({scenario,original:original[i],...(alternative&&{alternative:alternative[i]})})),
 decision:[{variable,original:12,...(alternative&&{alternative:8}),format:''}],
 alternative:alternative?{range:[Math.min(...alternative),Math.max(...alternative)]}:null,
 sensitivity:{variable:uncertainty,range:[40,120],inputFormat:'',spread:Math.max(...original)-Math.min(...original),
 crossings:[],flat:null,...(id==='container-yard'&&{nextSpread:170})}},
}));
