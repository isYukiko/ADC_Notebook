import {parentPort,workerData} from 'node:worker_threads';
import {runProjectJob,type ProjectJob} from '../recovery/project-archive';

if(parentPort){
  try{parentPort.postMessage(runProjectJob(workerData as ProjectJob))}
  catch(error){parentPort.postMessage({error:(error as Error).message})}
}
