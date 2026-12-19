import {resolveRecipes} from '../src/features/management/operations.mjs';
import * as ingredientQuantity from '../src/domain/costing/ingredientQuantity.mjs';
import {buildQuote} from '../src/domain/costing/quote.mjs';
import {matchesRecipeName} from '../src/features/recipes/recipeSearch.mjs';
import {assessRecipeCost} from '../src/domain/costing/recipeCost.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {transformWithEsbuild} from 'vite';
import {MODULE_GUIDES} from '../src/features/help/guides.mjs';
const root=new URL('../src/',import.meta.url);
const full=await readFile(new URL('main.jsx',root),'utf8');
const source=full.slice(full.indexOf('const blank='),full.indexOf('function AppProtegida'));
const compiled=(await transformWithEsbuild(source,'main.jsx',{loader:'jsx',format:'cjs'})).code;
const booksCode=(await transformWithEsbuild(await readFile(new URL('recetariosService.js',root),'utf8'),'recetariosService.js',{format:'cjs'})).code;
const nodes=x=>x&&typeof x==='object'?[x,...(x.children||[]).flat(Infinity).flatMap(nodes)]:[];
const text=x=>typeof x==='string'||typeof x==='number'?String(x):x&&typeof x==='object'?(x.children||[]).flat(Infinity).map(text).join(''):'';
test('exportar la cotización actual limpia el formulario; descargar una guardada no limpia otra nueva',async()=>{
 const app=setup('quote-owner',false,{ingredients:[{id:'sugar',name:'Azúcar',unit:'g',lastUnitCost:1}],books:[{id:'book',name:'Encargos',usage:'orders'}],recipes:[{id:'recipe',name:'Pastel',bookId:'book',yield:8,yieldUnit:'porción',scaling:'scalable',lines:[{ingredientId:'sugar',qty:10,unit:'g'}]}]});
 await app.boot();app.go('Cotizador');app.field('Recetario de encargos','book');app.field('Receta o artículo','recipe');app.field('Cliente','Cliente de prueba');
 app.component('QuoteAdditions').props.onPhoto('foto-de-prueba');app.render();
 const current=app.component('QuoteSheet');assert.equal(current.props.quote.customer,'Cliente de prueba');assert.equal(current.props.quote.referencePhoto,'foto-de-prueba');
 await app.button('Guardar cotización').props.onClick();app.render();
 current.props.onDownloaded();app.render();assert.equal(app.component('QuoteAdditions').props.photo,'');assert.equal(app.component('QuoteAdditions').props.fillings.length,0);assert.equal(app.button('Guardar cotización').props.disabled,true);
 const saved=app.component('QuoteSheet');assert.equal(saved.props.onDownloaded,undefined);assert.equal(saved.props.quote.customer,'Cliente de prueba');
});
function setup(owner,isAdmin=false,initial={}){
 let hooks=[],index=0,effects=[],calls=[],signouts=0,downloads=0,deleteFailure=false,editFailure=false;
 const empty={ingredients:[],materials:[],recipes:[],books:[],decorations:[],quotes:[],sales:[],settings:{},...initial};
 const react={createElement:(type,props,...children)=>({type,props:props||{},children}),Fragment:'fragment'};
 const serviceModule={exports:{}};vm.runInNewContext(booksCode,{module:serviceModule,exports:serviceModule.exports,require:()=>({supabase:{}})});
 const marker=name=>Object.assign(()=>null,{displayName:name});
 const ctx={resolveRecipes,...ingredientQuantity,buildQuote,matchesRecipeName,assessRecipeCost,React:react,console,etiquetaRendimiento:(unit,n)=>Number(n)===1?unit:unit,setTimeout:fn=>fn(),structuredClone,Intl,Date,Math,Number,Object,crypto:globalThis.crypto,Blob,window:{scrollTo(){}},
 URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},document:{getElementById:()=>null,createElement:()=>({click(){downloads++}})},
 FormData:class{constructor(form){this.values=form.values}get(key){return this.values[key]}},
 useState(initial){const i=index++;if(!hooks[i])hooks[i]={value:typeof initial==='function'?initial():initial};return [hooks[i].value,v=>hooks[i].value=typeof v==='function'?v(hooks[i].value):v]},
 useRef(initial){const i=index++;return hooks[i]??(hooks[i]={current:initial})},
 useEffect(fn,deps){const i=index++;if(!hooks[i]||deps.some((d,j)=>d!==hooks[i].deps[j])){hooks[i]={deps};effects.push(fn)}},
 supabase:{auth:{signOut:async()=>{signouts++;return {error:null}}}},
 cargarDatos:async()=>structuredClone(empty),loadFridge:async()=>({products:[],batches:[],movements:[]}),
 eliminarReceta:async(id,actor)=>{calls.push({type:'deleteRecipe',id,actor});if(deleteFailure)throw Error('Conexión interrumpida');return id},
 eliminarIngrediente:async(id,actor)=>{calls.push({type:'delete',id,actor});if(deleteFailure)throw Error('Conexión interrumpida');return id},
 obtenerReceta:async(id,actor)=>{calls.push({type:'openRecipe',actor});const recipe=empty.recipes.find(item=>item.id===id)||calls.find(call=>call.type==='recipes'&&call.item.id===id)?.item;if(!recipe)throw Error('Receta no disponible');return structuredClone({...recipe,editSnapshot:{test:true}})},
 actualizarReceta:async(form,original,actor)=>{calls.push({type:'editRecipe',actor});if(editFailure)throw Error('La receta cambió mientras la editabas.');return {...original,...structuredClone(form),id:original.id}},
 guardarArticulo:async(form,kind,actor)=>{calls.push({type:'catalog',actor});return {id:crypto.randomUUID(),...form,itemKind:kind,unit:kind==='material'?'unidad':'g',lastUnitCost:Object.hasOwn(form,'cost')?form.cost:1}},
 guardarRecetario:async(form,actor)=>{calls.push({type:'book',actor});return {id:crypto.randomUUID(),...form}},
 asignarRecetario:async(id,bookId,actor)=>{calls.push({type:'assign',actor});return {id,recipe_book_id:bookId}},
 guardarRecetaImportada:async(form,id,actor)=>{const item={...structuredClone(form),id};calls.push({type:'recipes',actor,item});return item},
 guardarRegistro:async(type,item,actor)=>{calls.push({type,actor,item:structuredClone(item)});return item},
 etiquetaUnidad:u=>u,tiposProducto:['Bizcocho','Galleta'],unidadesRendimiento:['unidad','g'],etiquetaArticulo:i=>i.name,
 costoMateriales:(items,qty)=>items.reduce((sum,i)=>sum+(qty[i.id]||0)*i.lastUnitCost,0),detalleMateriales:()=>[],
 ...serviceModule.exports,
 RecipeCategoryField:marker('RecipeCategoryField'),ImportRecipe:marker('ImportRecipe'),Brand:marker('Brand'),AppIcon:marker('AppIcon'),HomeDashboard:marker('HomeDashboard'),DeleteRecipe:marker('DeleteRecipe'),RecipeDetails:marker('RecipeDetails'),RecipeEditor:marker('RecipeEditor'),RecipeCostStatus:marker('RecipeCostStatus'),ModuleGuide:marker('ModuleGuide'),Catalogo:marker('Catalogo'),Recetarios:marker('Recetarios'),AsignarRecetario:marker('AsignarRecetario'),RecipeReadiness:marker('RecipeReadiness'),Tools:marker('Tools'),Solicitudes:marker('Solicitudes'),PersonasConAcceso:marker('PersonasConAcceso')};
 for(const name of ['QuoteAdditions','AppUpdates','ConnectionStatus','RecipeDrafts','NewStagedRecipe','TaskReminders','RecipeProfessional','ComposeRecipe','ProductionTimers','InventoryLedger','Directories','QualitySettings','Agenda','CashFinance'])ctx[name]=marker(name);ctx.IngredientMeasureHint=marker('IngredientMeasureHint');ctx.ProductCosts=marker('ProductCosts');ctx.RecipeCover=marker('RecipeCover');ctx.eliminarRecetario=async book=>{calls.push({type:'deleteBook',actor:owner,id:book.id});return book.id};ctx.useBrandDefaults=(_user,profile)=>({loading:false,defaults:{businessName:profile.business_name},error:''});ctx.useEntries=()=>({rows:[],setRows(){},loading:false,error:'',refresh(){}});ctx.QuoteBranding=marker('QuoteBranding');ctx.QuoteSheet=marker('QuoteSheet');ctx.Finance=marker('Finance');ctx.Orders=marker('Orders');ctx.Backups=marker('Backups');ctx.RecipeExtras=marker('RecipeExtras');
 ctx.useDraftState=(_scope,initial)=>[...ctx.useState(initial),()=>{}];ctx.DraftForm=marker('DraftForm');ctx.Inventory=marker('Inventory');ctx.Fridge=marker('Fridge');ctx.SalesForm=marker('SalesForm');
 // Sustituir solo las operaciones remotas, conservar filtros reales del recetario.
 ctx.guardarRecetario=async(form,actor)=>{calls.push({type:'book',actor});return {id:crypto.randomUUID(),...form}};
 ctx.asignarRecetario=async(id,bookId,actor)=>({id,recipe_book_id:bookId});
 vm.createContext(ctx);vm.runInContext(compiled+';this.renderApp=App;',ctx);
 let tree;
 function render(){index=0;tree=ctx.renderApp({session:{user:{id:owner,email:owner+'@example.invalid'}},profile:{},isAdmin});return tree}
 function button(label){if(label==='Recetas')label='Recetarios';if(label==='Agenda y cobros')label='Agenda';return nodes(tree).find(n=>n.type==='button'&&text(n)===label)}
 function component(name){return nodes(tree).find(n=>typeof n.type==='function'&&n.type.displayName===name)}
 async function boot(){render();for(const fn of effects.splice(0))fn();await new Promise(resolve=>setImmediate(resolve));render()}
 function go(tab,expected=tab){if(!button(tab)){const menu=nodes(tree).find(n=>n.type==='button'&&text(n).includes('Menú'));menu.props.onClick();render()}button(tab).props.onClick();render();if(tab==='Recetas'){const book=nodes(tree).find(n=>n.type==='button'&&text(n).startsWith('Abrir recetario '));if(book){book.props.onClick();render();}const list=nodes(tree).find(n=>n.type==='details'&&n.props['data-module-list']==='recipes');list?.props.onToggle({currentTarget:{open:true}});render();const detail=nodes(tree).find(n=>n.type==='details'&&n.props['data-recipe-id']);detail?.props.onToggle({currentTarget:{open:true}});render();}if(tab==='Nueva receta'){if(!button('Escribir nueva receta')){const label=nodes(tree).find(n=>n.type==='label'&&n.children[0]==='Recetario destino'),select=nodes(label).find(n=>n.type==='select'),option=nodes(select).find(n=>n.type==='option'&&n.props.value);if(option){select.props.onChange({target:{value:option.props.value}});render()}}if(!component('NewStagedRecipe')&&!component('RecipeReadiness'))button('Escribir nueva receta')?.props.onClick();render();}assert.equal(component('ModuleGuide').props.module,expected);assert.ok(MODULE_GUIDES[tab]?.steps.length);}
 function field(label,value){const row=nodes(tree).find(n=>n.type==='label'&&typeof n.children[0]==='string'&&n.children[0]===label);const control=nodes(row).find(n=>n.type==='select'||n.type==='input');control.props.onChange({target:{value}});render();if(label==='Filtrar por categoría'){const detail=nodes(tree).find(n=>n.type==='details'&&n.props['data-recipe-id']);detail?.props.onToggle({currentTarget:{open:true}});render();}}
 async function submit(values){if(component('SalesForm')){await component('SalesForm').props.onSave({...values,id:crypto.randomUUID(),gross:Number(values.gross),commission:Number(values.commission),productionCost:Number(values.productionCost),extra:Number(values.extra)});render();return;}const form=nodes(tree).find(n=>n.type==='form'||n.type?.displayName==='DraftForm');assert.ok(form);await form.props.onSubmit({preventDefault(){},currentTarget:{values,reset(){}}});render()}
 return {boot,go,render,button,component,field,submit,calls,setDeleteFailure:v=>deleteFailure=v,setEditFailure:v=>editFailure=v,get tree(){return tree},get signouts(){return signouts},get downloads(){return downloads}};
}
test('buscar sección reconoce acentos, abre el área y no muestra administración a una usuaria',async()=>{const app=setup('usuaria',false);await app.boot();app.field('Buscar sección','produccion');assert.ok(app.button('Producción'));assert.equal(app.button('Solicitudes'),undefined);app.button('Producción').props.onClick();app.render();assert.equal(app.component('ModuleGuide').props.module,'Producción');const search=nodes(app.tree).find(n=>n.type==='input'&&n.props.type==='search'&&n.props.placeholder==='Recetas, ventas, compras…');assert.equal(search.props.value,'');app.field('Buscar sección','solicitudes');assert.match(text(app.tree),/No hay secciones con ese nombre/);assert.equal(app.button('Solicitudes'),undefined);});
for(const [owner,admin] of [['administradora',true],['usuaria-a',false],['usuaria-b',false]])test('flujo completo de interfaz compartida: '+owner,async()=>{
 const app=setup(owner,admin);await app.boot();app.go('Recetas');
 assert.equal(app.component('ImportRecipe'),undefined);app.button('+ Crear o gestionar recetarios').props.onClick();app.render();await app.component('Recetarios').props.onSave({name:'Encargos',usage:'orders'});app.render();app.go('Nueva receta');
 assert.equal(app.component('NewStagedRecipe').props.ingredients.length,0);
 await app.component('NewStagedRecipe').props.onCreateIngredient({name:'Harina',price:100,quantity:100},'ingredient');app.render();
 const draftItem=app.component('NewStagedRecipe').props.ingredients[0];app.go('Herramientas');app.component('Tools').props.onUse({ingredientId:draftItem.id,qty:1,unit:'g'},false);app.render();
 app.go('Ingredientes');await assert.rejects(()=>app.component('Catalogo').props.onDelete(draftItem),/receta que estás preparando/);app.go('Nueva receta');
 const editor=app.component('NewStagedRecipe'),bookId=editor.props.bookId;
 await editor.props.onSave({name:'Galleta',bookId,productType:'Galleta',yield:12,yieldUnit:'unidad',scaling:'scalable',stages:[],lines:editor.props.initialLines},crypto.randomUUID());editor.props.onClearLegacy();app.render();
 const saved=app.calls.find(c=>c.type==='recipes');assert.equal(saved.item.lines.length,1);assert.equal(saved.item.lines[0].qty,1);assert.equal(saved.item.bookId,bookId);
 app.go('Materiales');await app.component('Catalogo').props.onSave({name:'Caja'},'material');app.render();
 app.go('Decoraciones');await app.submit({name:'Perlas',type:'Otros',price:'10'});assert.ok(app.calls.some(c=>c.type==='decorations'));
 app.go('Cotizador');app.field('Recetario de encargos',bookId);app.field('Receta o artículo',saved.item.id);assert.equal(app.button('Guardar cotización').props.disabled,false);await app.button('Guardar cotización').props.onClick();app.render();assert.ok(app.calls.some(c=>c.type==='quotes'));
 app.go('Ventas');await app.submit({date:'2026-10-31',channel:'Directa',description:'Pedido',gross:'100',commission:'0',productionCost:'50',extra:'0'});assert.ok(app.calls.some(c=>c.type==='sales'));
 app.go('Herramientas');assert.equal(app.component('Tools').props.owner,owner);
 for(const [tab,name] of [['Movimientos de inventario','InventoryLedger'],['Clientes y proveedores','Directories'],['Agenda y cobros','Agenda'],['Caja y rentabilidad','CashFinance'],['Calidad y configuración','QualitySettings']]){app.go(tab);assert.equal(app.component(name).props.owner,owner);assert.ok(app.component('ProductionTimers'));}
 app.go('Respaldo');assert.equal(app.component('Backups').props.owner,owner);assert.equal(typeof app.component('Backups').props.onRestored,'function');
 app.go('Inicio');const menu=nodes(app.tree).find(n=>n.type==='button'&&text(n).includes('Menú'));menu.props.onClick();app.render();assert.equal(!!app.button('Personas con acceso'),admin);assert.equal(!!app.button('Solicitudes'),admin);
 app.go('Ingredientes');const used=app.component('Catalogo').props.items[0];await assert.rejects(()=>app.component('Catalogo').props.onDelete(used),/receta guardada/);assert.ok(!app.calls.some(c=>c.type==='delete'));await app.button('Cerrar sesión').props.onClick();assert.equal(app.signouts,1);assert.ok(app.calls.every(c=>c.actor===owner));
});

test('guías reales disponibles por pantalla y ayuda administrativa reservada',async()=>{
 const react={createElement:(type,props,...children)=>({type,props:props||{},children})};const m={exports:{}};
 const code=(await transformWithEsbuild(await readFile(new URL('features/help/ModuleGuide.jsx',root),'utf8'),'ModuleGuide.jsx',{loader:'jsx',format:'cjs'})).code;
 vm.runInNewContext(code,{module:m,exports:m.exports,require:path=>path==='react'?react:path.includes('guides')?{MODULE_GUIDES}:{}});
 const Guide=m.exports.default;
 for(const [module,data] of Object.entries(MODULE_GUIDES)){
  const view=Guide({module,isAdmin:true});assert.equal(view.type,'details');assert.notEqual(view.props.open,true);assert.match(text(view),/Ejemplo:/);assert.ok(text(view).includes(data.steps[0]));
  if(data.adminOnly)assert.equal(Guide({module,isAdmin:false}),null);else assert.ok(Guide({module,isAdmin:false}));
 }
});

test('eliminar en la app conserva el catálogo si falla y lo actualiza solo después del guardado remoto',async()=>{
 const app=setup('cuenta-propia');await app.boot();app.go('Ingredientes');await app.component('Catalogo').props.onSave({name:'Harina'},'ingredient');app.render();const item=app.component('Catalogo').props.items[0];app.setDeleteFailure(true);
 await assert.rejects(()=>app.component('Catalogo').props.onDelete(item),/Conexión/);app.render();assert.equal(app.component('Catalogo').props.items.length,1);
 app.setDeleteFailure(false);await app.component('Catalogo').props.onDelete(item);app.render();assert.equal(app.component('Catalogo').props.items.length,0);assert.ok(app.calls.filter(c=>c.type==='delete').every(c=>c.actor==='cuenta-propia'&&c.id===item.id));
});

function costFixture(cost){return {books:[{id:'book',name:'Encargos',usage:'orders'}],ingredients:[{id:'ingredient',name:'Harina',unit:'g',lastUnitCost:cost}],recipes:[{id:'recipe',name:'Galletas',bookId:'book',productType:'Galleta',yield:12,yieldUnit:'unidad',scaling:'scalable',lines:[{ingredientId:'ingredient',qty:250,unit:'g'}]}]};}
for(const [owner,admin]of [['administradora',true],['usuaria-a',false],['usuaria-b',false]])test('costo incompleto impide cotizar incluso al invocar el manejador: '+owner,async()=>{
 const app=setup(owner,admin,costFixture(null));await app.boot();app.go('Recetas');assert.equal(app.component('RecipeCostStatus').props.assessment.complete,false);
 app.go('Cotizador');app.field('Recetario de encargos','book');app.field('Receta o artículo','recipe');assert.equal(app.button('Guardar cotización').props.disabled,true);assert.ok(!text(app.tree).includes('Precio sugerido'));assert.match(app.component('RecipeCostStatus').props.assessment.issues.join(' '),/precio/);
 await app.button('Guardar cotización').props.onClick();assert.ok(!app.calls.some(c=>c.type==='quotes'));
});
test('precio cero explícito permite cotizar; una cantidad vacía lo bloquea sin mostrar importes',async()=>{
 const app=setup('propietaria',false,costFixture(0));await app.boot();app.go('Cotizador');app.field('Recetario de encargos','book');app.field('Receta o artículo','recipe');assert.equal(app.button('Guardar cotización').props.disabled,false);assert.ok(text(app.tree).includes('Precio sugerido'));app.field('Cantidad de rendimientos','');assert.equal(app.button('Guardar cotización').props.disabled,true);assert.ok(!text(app.tree).includes('Precio sugerido'));
});

for(const [owner,admin]of [['administradora',true],['usuaria-a',false],['usuaria-b',false]])test('editar una receta conserva ID, histórico y borrador ante conflicto: '+owner,async()=>{
 const data=costFixture(.2);data.quotes=[{id:'historical',totalCost:50,price:100,recipeName:'Nombre histórico'}];const app=setup(owner,admin,data);await app.boot();app.go('Recetas');await app.button('Editar receta').props.onClick();app.render();let editor=app.component('RecipeEditor');assert.equal(editor.props.recipe.id,'recipe');app.go('Ingredientes');app.go('Recetas');assert.ok(app.component('RecipeEditor'));
 const form={...editor.props.recipe,name:'Nombre actualizado',yield:24,lines:[{ingredientId:'ingredient',qty:500,unit:'g'}]};app.setEditFailure(true);await assert.rejects(()=>editor.props.onSave(form,editor.props.recipe),/cambió/);app.render();assert.ok(app.component('RecipeEditor'));assert.ok(text(app.tree).includes('Galletas'));
 app.setEditFailure(false);editor=app.component('RecipeEditor');await editor.props.onSave(form,editor.props.recipe);app.render();assert.equal(app.component('RecipeEditor'),undefined);assert.ok(text(app.tree).includes('Nombre actualizado'));assert.equal(app.component('RecipeCostStatus').props.assessment.total,100);app.go('Cotizador');assert.ok(text(app.tree).includes('Nombre histórico'));assert.ok(app.calls.filter(c=>['openRecipe','editRecipe'].includes(c.type)).every(c=>c.actor===owner));
});
test('cancelar edición no guarda ni cambia la receta',async()=>{const app=setup('propietaria',false,costFixture(.2));await app.boot();app.go('Recetas');await app.button('Editar receta').props.onClick();app.render();app.component('RecipeEditor').props.onCancel();app.render();assert.equal(app.component('RecipeEditor'),undefined);assert.ok(!app.calls.some(c=>c.type==='editRecipe'));assert.ok(text(app.tree).includes('Galletas'));});
for(const [owner,admin]of [['administradora',true],['usuaria-a',false],['usuaria-b',false]])test('eliminar receta actualiza solo tras confirmación remota y conserva histórico: '+owner,async()=>{const data=costFixture(.2);data.quotes=[{id:'hist',recipeName:'Galletas históricas',price:100,totalCost:50}];const app=setup(owner,admin,data);await app.boot();app.go('Cotizador');app.field('Recetario de encargos','book');app.field('Receta o artículo','recipe');app.go('Recetas');app.setDeleteFailure(true);await assert.rejects(()=>app.component('DeleteRecipe').props.onDelete(data.recipes[0]),/Conexión/);app.render();assert.ok(app.component('DeleteRecipe'));app.setDeleteFailure(false);await app.component('DeleteRecipe').props.onDelete(data.recipes[0]);app.render();assert.equal(app.component('DeleteRecipe'),undefined);app.go('Ingredientes');assert.equal(app.component('Catalogo').props.items.length,1);app.go('Cotizador');assert.equal(app.button('Guardar cotización').props.disabled,true);assert.match(text(app.tree),/Galletas históricas/);assert.ok(app.calls.filter(c=>c.type==='deleteRecipe').every(c=>c.actor===owner&&c.id==='recipe'));});
test('accesos del inicio navegan y abren receta con ficha desplegada',async()=>{const app=setup('propietaria',false,costFixture(.2));await app.boot();const home=app.component('HomeDashboard');home.props.onNavigate('Herramientas');app.render();assert.ok(app.component('Tools'));app.go('Inicio');app.component('HomeDashboard').props.onRecipe(costFixture(.2).recipes[0]);app.render();assert.equal(app.component('ModuleGuide').props.module,'Recetas');assert.equal(app.component('RecipeDetails').props.defaultOpen,true);assert.ok(!app.calls.some(c=>c.type==='editRecipe'));});

test('categorías organizan y filtran recetas sin mezclar recetarios',async()=>{const data=costFixture(.2);data.recipes=[{...data.recipes[0],id:'masa',name:'Masa',category:'Masas'},{...data.recipes[0],id:'relleno',name:'Crema',category:'Rellenos'}];const app=setup('usuaria-categorias',false,data);await app.boot();app.go('Recetas');app.field('Filtrar por categoría','Masas');assert.equal(app.component('RecipeDetails').props.recipe.id,'masa');assert.ok(!text(app.tree).includes('Crema'));app.field('Filtrar por categoría','Rellenos');assert.equal(app.component('RecipeDetails').props.recipe.id,'relleno');app.field('Filtrar por categoría','all');assert.match(text(app.tree),/Masas/);assert.match(text(app.tree),/Rellenos/);});

for(const owner of ['admin-registro','usuaria-registro-a','usuaria-registro-b'])test('importador registra catálogo y recetario solo para su cuenta: '+owner,async()=>{const app=setup(owner,false);await app.boot();app.go('Recetas');app.button('+ Crear o gestionar recetarios').props.onClick();app.render();const book=await app.component('Recetarios').props.onSave({name:'Mi recetario',usage:'delivery'});app.render();app.go('Nueva receta');app.button('Subir receta en PDF o foto').props.onClick();app.render();const saved=await app.component('ImportRecipe').props.onCreateIngredient({name:'Harina',supplier:'Mi tienda',price:100,quantity:1,unit:'kg'});app.render();assert.ok(app.component('ImportRecipe').props.books.some(b=>b.id===book.id));assert.ok(app.component('ImportRecipe').props.ingredients.some(i=>i.id===saved.id));assert.ok(app.calls.filter(c=>c.type==='catalog'||c.type==='book').every(c=>c.actor===owner));});

// An open draft remains reachable even when Home opens a different recipe/filter.
test('una edición pendiente permanece visible al abrir otra receta desde Inicio',async()=>{const data=costFixture(.2);data.recipes.push({...data.recipes[0],id:'other',name:'Otra receta'});const app=setup('propietaria',false,data);await app.boot();app.go('Recetas');await app.button('Editar receta').props.onClick();app.render();const edited=app.component('RecipeEditor').props.recipe.id;app.go('Inicio');app.component('HomeDashboard').props.onRecipe(data.recipes.find(r=>r.id!==edited));app.render();assert.equal(app.component('RecipeEditor').props.recipe.id,edited);app.component('RecipeEditor').props.onCancel();app.render();assert.equal(app.component('RecipeEditor'),undefined);});

test('recetario, lista y receta se abren por separado y editar queda dentro de la receta',async()=>{const app=setup('propietaria',false,costFixture(.2));await app.boot();app.button('Recetas').props.onClick();app.render();assert.equal(app.component('RecipeDetails'),undefined);assert.equal(app.component('ImportRecipe'),undefined);app.button('Abrir recetario Encargos').props.onClick();app.render();const list=nodes(app.tree).find(n=>n.type==='details'&&n.props['data-module-list']==='recipes');assert.equal(list.props.open,true);list.props.onToggle({currentTarget:{open:true}});app.render();assert.equal(app.component('RecipeDetails'),undefined);assert.equal(app.button('Editar receta'),undefined);const row=nodes(app.tree).find(n=>n.type==='details'&&n.props['data-recipe-id']);row.props.onToggle({currentTarget:{open:true}});app.render();assert.ok(app.component('RecipeDetails'));assert.ok(app.button('Editar receta'));});

test('áreas separadas conservan recetario y herramientas abre el formulario nuevo',async()=>{const data=costFixture(.2),app=setup('usuaria-separada',false,data);await app.boot();app.go('Nueva receta');assert.equal(app.component('RecipeDetails'),undefined);assert.ok(app.component('NewStagedRecipe'));app.go('Costos de productos');assert.equal(app.component('ProductCosts').props.owner,'usuaria-separada');assert.equal(app.component('RecipeDetails'),undefined);app.go('Herramientas');app.component('Tools').props.onUse({ingredientId:'ingredient',qty:125,unit:'g'},false);app.render();assert.equal(app.component('ModuleGuide').props.module,'Nueva receta');assert.ok(app.component('NewStagedRecipe'));assert.equal(app.component('RecipeDetails'),undefined);assert.match(text(app.tree),/Cantidad preparada/);});
test('Mi nevera abre el costo del producto elegido y dispone de actualización de existencias',async()=>{const u=setup('cuenta-nevera',false);await u.boot();u.go('Mi nevera');const fridge=u.component('Fridge');assert.equal(typeof fridge.props.onStockChanged,'function');assert.equal(typeof fridge.props.onOpenCosts,'function');fridge.props.onOpenCosts('receta-elegida');u.render();assert.equal(u.component('ProductCosts').props.requestedRecipeId,'receta-elegida');});
