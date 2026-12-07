export const appendFile = async () => {}; export const mkdir = async () => {}; export const readFile = async () => { throw new Error('nofs'); };
export const writeFile = async () => {}; export const chmod = async () => {}; export const unlink = async () => {};
export const homedir = () => '/'; export const tmpdir = () => '/'; export const join = (...a: string[]) => a.join('/'); export const dirname = (p: string) => p;
export const spawn = () => { throw new Error('nospawn'); };
export default {};
