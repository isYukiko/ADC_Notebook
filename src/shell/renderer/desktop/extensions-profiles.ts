import type {Input} from './contracts.js';
import type {SimulationLayout} from './extensions-templates.js';
import {tones} from './ui-icons.js';

type ExtensionField=[label:string,width:2|3|4|6,hint:string,images?:boolean,nativeKey?:string];

type ExtensionProfile={titles:[string,string,string];sections:ExtensionField[][];extras:ExtensionField[]};

export const specProfile:ExtensionProfile={
  titles:['Measurement Definition','Limits & Conditions','Verification Results'],
  sections:[
    [['Module',3,'ADC core',false,'Module'],['Testbench',3,'Library / cell / view',false,'Test'],
     ['Parameter',4,'SNDR',true],['Unit',2,'dB'],['Measurement Expression',6,'Calculator expression or measurement method',true]],
    [['Minimum',2,'Lower limit'],['Typical',2,'Design target'],['Maximum',2,'Upper limit'],
     ['Process',2,'TT / SS / FF',false,'Corner'],['VDD',2,'1.8 V',false,'Supply'],['Temperature',2,'27 °C',false,'Temperature'],
     ['Test Conditions',6,'Input amplitude, frequency, sample rate and load',true]],
    [['Measured Value',2,'Result'],['Margin',2,'To nearest limit'],['Status',2,'Pass / Fail / Pending'],
     ['Evidence',6,'Run ID, result or plot',true]]
  ],
  extras:[['Spec ID',3,'Requirement ID'],['Source',3,'Datasheet or design brief',true],['Worst Corner',3,'Process, supply and temperature'],['Notes',6,'Notes',true]]
};

const debugProfile:ExtensionProfile={
  titles:['Issue Summary','Reproduction','Root Cause & Fix'],
  sections:[
    [['Issue',6,'Describe the failure'],['Module',2,'ADC core',false,'Module'],['Revision',2,'Design revision'],['Status',2,'Open / Fixed / Verified'],
     ['Expected Behavior',3,'Expected result',true],['Observed Behavior',3,'Failure signature or plot',true]],
    [['Testbench',3,'Library / cell / view'],['Run ID',3,'ADE history or run name'],
     ['Process',2,'TT / SS / FF',false,'Corner'],['VDD',2,'1.8 V',false,'Supply'],['Temperature',2,'27 °C',false,'Temperature'],
     ['Steps to Reproduce',6,'Stimulus, variables and sequence',true]],
    [['Root Cause',6,'What caused the failure?',true],['Fix',6,'Circuit or configuration change',true],
     ['Regression Check',6,'Retested corners, results and remaining risks',true]]
  ],
  extras:[['Severity',3,'Impact'],['Owner',3,'Responsible engineer'],['Hypothesis',6,'Possible cause',true],['Error Log',6,'Simulator messages',true],['Notes',6,'Notes',true]]
};

export const layoutProfile:ExtensionProfile={
  titles:['Floorplan','Isolation & Routing','Parasitic Extraction'],
  sections:[
    [['Overview',6,'Block placement, dimensions and orientation',true],
     ['Signal Flow',6,'Input and output paths, feedback and clock routing',true]],
    [['Ana-Dig Iso',6,'Analog and digital isolation, wells, guard rings and supplies',true],
     ['Logic',6,'Control logic, clock distribution and switching paths',true],
     ['Key Node',6,'Sensitive nets, matching and shielding',true]],
    [['C+CC',6,'Ground and coupling capacitance by net',true],
     ['R+C+CC',6,'Extracted resistance, ground capacitance and coupling capacitance',true]]
  ],
  extras:[]
};

export function profileFor(name?:string){
  return name==='Spec'?specProfile:name==='Debug'?debugProfile:name==='Layout'?layoutProfile:undefined;
}

type LayoutField=NonNullable<Input['fieldLayout']>[number];

export function profileFields(profile:ExtensionProfile,part:number,prefix='',analysis=1):LayoutField[]{
  const owner=prefix+['Module','Corner','Analysis '+analysis][part];
  const slots=[['Module','Library','Test','View','Config'],['Comment','Corner','Supply','Temperature','Variables'],
    ['Analysis '+analysis,'Run Options '+analysis,'Outputs '+analysis]][part]!;
  const entries:LayoutField[]=profile.sections[part]!.map(([label,width,,allowImages,native],i)=>({
    key:native?prefix+native:'custom-profile-'+crypto.randomUUID(),label,width:String(width),
    allowImages:!!allowImages,collapsed:false,removed:false,color:tones[i%tones.length],
    custom:native?undefined:{owner,value:''}
  }));
  // Keep absent simulation slots as removal markers for existing readers and round trips.
  for(const slot of slots)if(!entries.some(x=>x.key===prefix+slot))
    entries.push({key:prefix+slot,removed:true,collapsed:false});
  return entries;
}

export function profileLayout(profile:ExtensionProfile):SimulationLayout{
  const headings:NonNullable<Input['headings']>={};
  ['Testpath','Interactive','Analyses'].forEach((key,i)=>{
    headings[key]={title:profile.titles[i]!,level:i===2?2:1,color:tones[i===2?1:0]!};
  });
  return {name:'',headings,fields:profile.sections.flatMap((_,i)=>profileFields(profile,i))};
}
