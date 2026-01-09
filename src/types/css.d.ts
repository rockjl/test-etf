// 声明所有 .css 文件的导入是合法的，类型为“任意模块”
declare module '*.css' {
  const content: any;
  export default content;
}