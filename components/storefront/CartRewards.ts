'use client'
import {createContext} from 'react'
type Offer={id:string,title:string,cost:number,cents:number}
export const CartRewards=createContext<{player:string,offers:Offer[],balance:number,currency:string,store:string}|null>(null)
