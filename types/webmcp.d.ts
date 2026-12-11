/*
 * Atributele declarative WebMCP (https://developer.chrome.com/docs/ai/webmcp).
 * Un <form> cu `toolname` și `tooldescription` devine o unealtă pe care un agent AI din browser
 * o poate folosi; `toolparamdescription` explică fiecare câmp. React le trimite neschimbate în DOM,
 * aici doar le facem cunoscute pentru TypeScript.
 */
import "react";

declare module "react" {
  interface FormHTMLAttributes<T> extends HTMLAttributes<T> {
    toolname?: string;
    tooldescription?: string;
  }
  interface InputHTMLAttributes<T> extends HTMLAttributes<T> {
    toolparamdescription?: string;
  }
  interface SelectHTMLAttributes<T> extends HTMLAttributes<T> {
    toolparamdescription?: string;
  }
  interface TextareaHTMLAttributes<T> extends HTMLAttributes<T> {
    toolparamdescription?: string;
  }
}
