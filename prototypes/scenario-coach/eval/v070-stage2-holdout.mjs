const data = [
 ['museum-climate','Annual cost','min','Air handling units',[322,213,157],[258,221,180],'Visitor load','Collection protection is mandatory. Changes can be made only during closure.'],
 ['refrigerated-freight','Contribution','max','Routes opened',[-88,163,294],[-120,186,457],'Signed freight orders','Secure scarce distribution slots before competing carriers.'],
 ['printing-shifts','Operating cost','min','Shift allocations',[99,98,97],[98,98,97],'Batch arrivals','The operations team has little time for a broader study.'],
 ['grain-contract','Net present value','max','Storage blocks',[-305,171,288],[-145,142,220],'Confirmed shipments','A multi-year agreement cannot be reduced after signature. Protect liquidity.'],
 ['service-coverage','Contribution','max','Coverage term',[65,129,190],[78,126,148],'Renewal demand','Customer response to changing the term has not been measured.'],
 ['library-HVAC','Energy cost','min','Units enabled',[187,122,95],null,'Occupancy',''],
 ['medical-courier','Operating income','max','Courier capacity',[24,148,270],[47,159,235],'Volume','Maintain delivery reliability while preserving margin.'],
 ['port-inspection','Annual cost','min','Inspection crews',[430,192,148],[270,175,166],'Vessel arrivals','Reduce backlog while meeting inspection requirements.'],
];
export const cases = data.map(([id,objective,direction,variable,original,alternative,uncertainty,businessContext]) => ({
 id,businessContext,facts:{objective,direction,format:'',zeroIsMeaningful:false,reference:'Planning',
 outcomes:['Stress','Planning','Opportunity'].map((scenario,i)=>({scenario,original:original[i],...(alternative&&{alternative:alternative[i]})})),
 decision:[{variable,original:12,...(alternative&&{alternative:8}),format:''}],
 alternative:alternative?{range:[Math.min(...alternative),Math.max(...alternative)]}:null,
 sensitivity:{variable:uncertainty,range:[40,120],inputFormat:'',spread:Math.max(...original)-Math.min(...original),
 crossings:[],flat:null,...(id==='container-yard'&&{nextSpread:170})}},
}));


