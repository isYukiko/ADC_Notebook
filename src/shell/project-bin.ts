import * as fs from 'node:fs';
import * as path from 'node:path';
import { validateProject, type Project, type ProjectId } from '../contracts';

export class ProjectBin {
  constructor(private root: string) {}
  private folder(id: ProjectId) {
    if (!/^proj-[a-z0-9_-]+$/i.test(id)) throw Error('Invalid project ID');
    return path.join(this.root, 'trash', id);
  }
  private live(id: ProjectId) { return path.join(this.root, 'projects', id + '.json'); }
  private archived(id: ProjectId) { return path.join(this.folder(id), id + '.json'); }

  list(): Project[] {
    const bin = path.join(this.root, 'trash');
    if (!fs.existsSync(bin)) return [];
    if (fs.lstatSync(bin).isSymbolicLink()) throw Error('Invalid trash location');
    const projects: Project[] = [];
    for (const entry of fs.readdirSync(bin, {withFileTypes:true})) {
      if (!entry.isDirectory() || !/^proj-[a-z0-9_-]+$/i.test(entry.name)) continue;
      const id = entry.name as ProjectId;
      const file = this.archived(id);
      if (!fs.existsSync(file)) continue;
      if (!fs.lstatSync(file).isFile()) throw Error('Invalid archive');
      const project: Project = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (project.id !== id || !validateProject(project).valid) throw Error('Invalid project archive');
      projects.push(project);
    }
    return projects;
  }

  archive(id: ProjectId) {
    const dir = this.folder(id);
    fs.mkdirSync(dir, {recursive:true});
    if (fs.lstatSync(dir).isSymbolicLink() || fs.readdirSync(dir).length) throw Error('Archive already exists');
    fs.renameSync(this.live(id), this.archived(id));
  }

  private relocate(project: Project, restore: boolean, protectedIds: Set<string>) {
    const files = path.join(this.root, 'files');
    if (fs.existsSync(files) && fs.lstatSync(files).isSymbolicLink()) throw Error('Invalid file store');
    for (const file of Object.values(project.files)) {
      if (file.kind !== 'copy' || protectedIds.has(file.id) || !/^[a-z0-9_-]+$/i.test(file.id)) continue;
      const live = path.join(files, file.id);
      const archived = path.join(this.folder(project.id), file.id);
      const [src, dest] = restore ? [archived,live] : [live,archived];
      if (!fs.existsSync(src)) continue;
      if (fs.existsSync(dest) || !fs.lstatSync(src).isDirectory()) throw Error('Managed file conflict');
      fs.renameSync(src, dest);
    }
  }

  restore(project: Project) {
    if (fs.existsSync(this.live(project.id))) throw Error('Project already exists');
    this.relocate(project, true, new Set());
    fs.renameSync(this.archived(project.id), this.live(project.id));
  }

  async empty(active: readonly Project[], recycle: (dir:string)=>Promise<void>) {
    const pending = this.list();
    while (pending.length) {
      const project = pending.shift()!;
      const keep = new Set([...active,...pending].flatMap(p => Object.keys(p.files)));
      const dir = this.folder(project.id);
      const allowed = new Set([project.id + '.json', ...Object.values(project.files)
        .filter(f => f.kind === 'copy').map(f => f.id)]);
      if (fs.readdirSync(dir).some(name => !allowed.has(name))) throw Error('Unexpected archive contents');
      this.relocate(project, false, keep);
      // A failed OS transfer leaves the entire archive restorable, including moved copies.
      await recycle(dir);
    }
  }
}
