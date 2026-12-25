const field=(id,type,opts={})=>({id,name:id,type,pk:false,required:true,ref:null,...opts});
export function demo(){return {format:'schemacanvas',version:1,name:'Field Atlas',tables:[
 {id:'stations',name:'stations',x:32,y:52,columns:[field('id','INTEGER',{pk:true}),field('name','TEXT'),field('region','TEXT'),field('elevation','REAL',{required:false})]},
 {id:'visits',name:'visits',x:340,y:130,columns:[field('id','INTEGER',{pk:true}),field('station_id','INTEGER',{ref:{table:'stations',column:'id'}}),field('visited_at','TEXT'),field('observer','TEXT')]},
 {id:'readings',name:'readings',x:655,y:228,columns:[field('id','INTEGER',{pk:true}),field('visit_id','INTEGER',{ref:{table:'visits',column:'id'}}),field('probe_id','INTEGER',{ref:{table:'probes',column:'id'}}),field('value','REAL')]},
 {id:'probes',name:'probes',x:340,y:345,columns:[field('id','INTEGER',{pk:true}),field('model','TEXT'),field('unit','TEXT')]}
]};}
