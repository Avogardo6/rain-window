// Keep the checklist independent of timer resets, new days and the settings form.
;(()=>{
  const key='rainwindow.plans.1'
  const list=$('planList'),input=$('planInput'),add=$('addPlan')
  const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
  function load(){
    const value=read(key)
    const ids=new Set()
    if(!Array.isArray(value))return []
    return value.filter(p=>{
      if(!p||typeof p.id!=='string'||ids.has(p.id)||typeof p.text!=='string'||!p.text.trim())return false
      ids.add(p.id);return true
    }).map(p=>({id:p.id,text:p.text,done:p.done===true}))
  }
  let items=load(),undo=[],draft=null
  function summary(){
    const count=items.filter(p=>p.done).length,total=items.length
    const value=count+'/'+total
    $('planCount').hidden=!total
    $('planCount').textContent=total?value:''
    $('plans').setAttribute('aria-label',total?'计划，已完成 '+count+' 项，共 '+total+' 项':'我的计划')
    $('planSummary').textContent=total?(count===total?'全部完成':'已完成 '+value):''
    $('planEmpty').hidden=!!total
    $('clearPlans').hidden=!count
    $('planBar').hidden=!count&&!undo.length
    $('undoPlan').hidden=!undo.length
    $('planStatus').textContent=undo.length?'移除 '+undo.length+' 项':''
    $('planWarning').hidden=saved
  }
  function save(){
    storeLocal(key,items)
    summary()
  }
  function remove(matches){
    undo=[]
    items=items.filter((p,index)=>{
      if(!matches(p))return true
      undo.push({p,index});return false
    })
    if(!undo.length)return
    if(draft&&undo.some(({p})=>p.id===draft.id))draft=null
    save();render()
    $('undoPlan').focus({preventScroll:true})
  }
  $('clearPlans').onclick=()=>remove(p=>p.done)
  $('undoPlan').onclick=()=>{
    const first=undo[0]?.index
    for(const {p,index} of undo)items.splice(index,0,p)
    undo=[];save();render()
    list.children[first]?.querySelector('input,textarea')?.focus()
  }
  function normalRow(p){
    const row=$('planItem').content.firstElementChild.cloneNode(true)
    const check=row.querySelector('input'),edit=row.querySelector('.editPlan'),del=row.querySelector('.removePlan')
    check.checked=p.done
    row.querySelector('span').textContent=p.text
    check.onchange=()=>{p.done=check.checked;save()}
    edit.title='编辑计划';del.title='删除计划'
    edit.setAttribute('aria-label','编辑计划 '+p.text)
    del.setAttribute('aria-label','删除计划 '+p.text)
    edit.onclick=()=>{
      if(draft&&draft.id!==p.id){list.querySelector('textarea')?.focus();return}
      draft={id:p.id,text:p.text};render()
      const field=list.querySelector('textarea')
      field.focus();field.select()
    }
    del.onclick=()=>remove(item=>item.id===p.id)
    return row
  }
  function editingRow(p){
    const row=document.createElement('li')
    const field=document.createElement('textarea')
    field.rows=1;field.value=draft.text;field.setAttribute('aria-label','编辑计划内容')
    field.enterKeyHint='done'
    const finish=accept=>{
      if(accept){
        const text=field.value.trim()
        if(!text){field.focus();return}
        p.text=text;save()
      }
      draft=null
      const next=normalRow(p)
      row.replaceWith(next);next.querySelector('.editPlan').focus()
    }
    const ok=document.createElement('button'),cancel=document.createElement('button')
    ok.className='savePlan';ok.textContent='保存';cancel.textContent='取消'
    ok.onclick=()=>finish(true);cancel.onclick=()=>finish(false)
    field.oninput=()=>{draft.text=field.value;ok.disabled=!field.value.trim()}
    field.oninput()
    row.onkeydown=e=>{
      if(e.isComposing||e.keyCode===229)return
      if(e.key==='Escape'||(e.target===field&&e.key==='Enter'&&!e.shiftKey)){
        e.preventDefault();e.stopPropagation();finish(e.key==='Enter')
      }
    }
    row.append(field,ok,cancel)
    return row
  }
  function render(){
    const top=list.scrollTop
    const content=document.createDocumentFragment()
    for(const item of items)content.append(draft?.id===item.id?editingRow(item):normalRow(item))
    list.replaceChildren(content);list.scrollTop=top
    summary()
  }
  input.oninput=()=>{add.disabled=!input.value.trim()}
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&!e.shiftKey){
      e.preventDefault()
      if(!add.disabled)$('planForm').requestSubmit()
    }
  }
  $('planForm').onsubmit=e=>{
    e.preventDefault()
    const lines=input.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
    if(!lines.length)return
    for(const text of lines){
      const item={id:uid(),text,done:false}
      items.push(item);list.append(normalRow(item))
    }
    input.value='';add.disabled=true
    save();input.focus({preventScroll:true})
    list.scrollTop=list.scrollHeight
  }
  window.addEventListener('storage',e=>{
    if(e.key!==key&&e.key!==null)return
    items=load();undo=[]
    if(draft&&!items.some(p=>p.id===draft.id)){
      input.value=[input.value,draft.text].filter(Boolean).join('\n')
      input.oninput();draft=null
    }
    const editing=list.querySelector('textarea')
    const caret=editing===document.activeElement?editing.selectionStart:null
    render()
    if(caret!==null&&draft){
      const el=list.querySelector('textarea');el.focus();el.setSelectionRange(caret,caret)
    }
  })
  render()
})()
