export async function exportThenReset(exportFile,reset){
 await exportFile();
 reset?.();
}
