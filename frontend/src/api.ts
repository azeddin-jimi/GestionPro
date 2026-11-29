import axios from 'axios'
export const api=axios.create({baseURL:import.meta.env.VITE_API_URL||'http://localhost:8080'})
api.interceptors.request.use(config=>{const token=localStorage.getItem('gestionpro_token');if(token)config.headers.Authorization=`Bearer ${token}`;return config})
api.interceptors.response.use(v=>v,error=>{if(error.response?.status===401){localStorage.removeItem('gestionpro_token');localStorage.removeItem('gestionpro_user');if(location.pathname!=='/login')location.href='/login'}return Promise.reject(error)})
