import {
  AlignCenter,AlignJustify,AlignLeft,AlignRight,ArrowDown,ArrowUp,Bold,BookOpen,Brackets,Check,ChevronDown,ChevronLeft,ChevronRight,ChevronUp,
  ChartSpline,CircleAlert,ClipboardPaste,CircleCheck,Cloud,CloudCheck,Files,Columns2,Copy,CopyPlus,Download,Ellipsis,Eraser,File,FileDown,FilePlus,FileText,FolderOpen,
  Grid2x2,Grid3x3,GripVertical,Heading,Highlighter,Image,IndentDecrease,IndentIncrease,Italic,Keyboard,LayoutGrid,LibraryBig,List,ListChecks,ListOrdered,
  ListPlus,ListTree,Minus,Monitor,Moon,MoveHorizontal,MoveVertical,PanelBottom,PanelLeft,PanelRight,Pencil,Pilcrow,Plus,Printer,Redo2,RotateCcw,
  Rows3,Save,Scan,Search,Settings,Shapes,Sigma,SlidersHorizontal,Square,SquareSplitVertical,Strikethrough,Subscript,Sun,Superscript,Table,Trash2,
  Triangle,Type,Underline,Undo2,Upload,WrapText,X,createElement,
} from 'lucide'

const icons={
  'align-center':AlignCenter,'align-justify':AlignJustify,'align-left':AlignLeft,'align-right':AlignRight,down:ArrowDown,up:ArrowUp,bold:Bold,book:BookOpen,
  brackets:Brackets,check:Check,'chevron-down':ChevronDown,'chevron-left':ChevronLeft,'chevron-right':ChevronRight,'chevron-up':ChevronUp,graph:ChartSpline,
  alert:CircleAlert,done:CircleCheck,cloud:Cloud,'cloud-check':CloudCheck,files:Files,columns:Columns2,copy:Copy,duplicate:CopyPlus,download:Download,more:Ellipsis,clear:Eraser,
  file:File,'file-down':FileDown,'file-plus':FilePlus,'file-text':FileText,open:FolderOpen,parts:Grid2x2,grid:Grid3x3,grip:GripVertical,heading:Heading,
  highlight:Highlighter,image:Image,outdent:IndentDecrease,indent:IndentIncrease,italic:Italic,keyboard:Keyboard,layout:LayoutGrid,bank:LibraryBig,
  list:List,choices:ListChecks,'list-ordered':ListOrdered,'add-part':ListPlus,tree:ListTree,minus:Minus,system:Monitor,dark:Moon,width:MoveHorizontal,
  height:MoveVertical,'panel-bottom':PanelBottom,'panel-left':PanelLeft,'panel-right':PanelRight,edit:Pencil,paragraph:Pilcrow,plus:Plus,print:Printer,
  redo:Redo2,restore:RotateCcw,lines:Rows3,save:Save,whole:Scan,search:Search,settings:Settings,shapes:Shapes,sigma:Sigma,properties:SlidersHorizontal,
  paste:ClipboardPaste,blank:Square,'page-break':SquareSplitVertical,strike:Strikethrough,subscript:Subscript,light:Sun,superscript:Superscript,table:Table,trash:Trash2,
  triangle:Triangle,text:Type,underline:Underline,undo:Undo2,upload:Upload,wrap:WrapText,close:X,
}
/** @param {string} name @returns {SVGElement} */
export function icon(name) {
  const drawn=createElement(/** @type {any} */(icons)[name]||Square,{width:18,height:18,'stroke-width':1.7,'aria-hidden':'true'})
  drawn.classList.add('icon')
  return drawn
}
