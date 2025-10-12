// index.ts - CÓDIGO ATUALIZADO E PRONTO PARA DEPLOY

import express, { Request, Response } from "express";
import * as admin from "firebase-admin";
import bcrypt from "bcrypt";
import cors from "cors";
import 'dotenv/config'; // Importa a biblioteca para carregar variáveis de ambiente

let serviceAccount;

if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    try {
        serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    } catch (e) {
        console.error('Erro ao fazer parse da service account key da variável de ambiente:', e);
    }
} else {
    try {
        serviceAccount = require("../serviceAccountKey.json");
    } catch (e) {
        console.error('Erro ao ler o arquivo local serviceAccountKey.json. Certifique-se que ele existe.', e);
    }
}

if (serviceAccount) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
} else {
    console.error('Credenciais do Firebase não foram encontradas. O servidor não pode iniciar.');
    process.exit(1);
}

const db = admin.firestore();
const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ROTA DE REGISTRO (Sem alterações)
app.post("/registrar", async (req: Request, res: Response) => {
  try {
    const { nome, email, senha, telefone, estado, tipo_usuario } = req.body;
    if (!nome || !email || !senha || !telefone || !estado || !tipo_usuario) {
      return res
        .status(400)
        .json({ sucesso: false, mensagem: "Todos os campos são obrigatórios." });
    }
    const proprietariosRef = db.collection("proprietarios");
    const snapshot = await proprietariosRef.where("email", "==", email).get();
    if (!snapshot.empty) {
      return res
        .status(409)
        .json({ sucesso: false, mensagem: "Este email já está em uso." });
    }
    const senhaHash = await bcrypt.hash(senha, 10);
    const novoProprietario = await proprietariosRef.add({
      nome,
      email,
      senha: senhaHash,
      telefone,
      estado,
      tipo_usuario,
      criadoEm: new Date(),
    });
    console.log("Novo proprietário cadastrado com id:", novoProprietario.id);
    res
      .status(201)
      .json({ sucesso: true, mensagem: "Cadastro realizado com sucesso!" });
  } catch (error) {
    console.error("Erro ao registrar proprietário:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});

// ROTA DE LOGIN (Sem alterações)
app.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, senha } = req.body;
    if (!email || !senha) {
      return res
        .status(400)
        .json({ sucesso: false, mensagem: "Email e senha são obrigatórios." });
    }
    const proprietariosRef = db.collection("proprietarios");
    const snapshot = await proprietariosRef.where("email", "==", email).limit(1).get();
    if (snapshot.empty) {
      return res
        .status(401)
        .json({ sucesso: false, mensagem: "Email ou senha inválidos." });
    }
    const proprietarioDoc = snapshot.docs[0];
    const proprietarioData = proprietarioDoc.data();
    const senhaValida = await bcrypt.compare(senha, proprietarioData.senha);
    if (!senhaValida) {
      return res
        .status(401)
        .json({ sucesso: false, mensagem: "Email ou senha inválidos." });
    }
    console.log("Login bem-sucedido para:", email);
    res.status(200).json({
      sucesso: true,
      mensagem: "Login bem-sucedido!",
      usuario: {
        id: proprietarioDoc.id,
        nome: proprietarioData.nome,
        email: proprietarioData.email,
        telefone: proprietarioData.telefone,
        estado: proprietarioData.estado,
        tipo_usuario: proprietarioData.tipo_usuario
      },
    });
  } catch (error) {
    console.error("Erro ao fazer login:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});

// ROTAS DE PETS
app.post("/pets", async (req: Request, res: Response) => {
  try {
    const { name, breed, imageUrl, vaccines, ownerId, birthYear, isNeutered, gender, weight } = req.body;
    if (!name || !breed || !ownerId) {
      return res
        .status(400)
        .json({ sucesso: false, mensagem: "Dados do pet e ID do proprietário são obrigatórios." });
    }
    const novoPet = await db.collection("pets").add({
      name,
      breed,
      imageUrl: imageUrl || "",
      vaccines: vaccines || [],
      ownerId,
      birthYear: birthYear || null,
      isNeutered: isNeutered || false,
      gender: gender || null,
      weight: weight || null,
      criadoEm: new Date(),
    });
    console.log("Novo pet adicionado com id:", novoPet.id);
    res.status(201).json({
      sucesso: true,
      mensagem: "Pet adicionado com sucesso!",
      id: novoPet.id,
    });
  } catch (error) {
    console.error("Erro ao adicionar pet:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});
app.get("/pets", async (req: Request, res: Response) => {
  try {
    const ownerId = req.query.ownerId as string;
    if (!ownerId) {
      return res
        .status(400)
        .json({ sucesso: false, mensagem: "ID do proprietário é obrigatório." });
    }
    const petsSnapshot = await db
      .collection("pets")
      .where("ownerId", "==", ownerId)
      .get();
    const pets = petsSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
    res.status(200).json({ sucesso: true, pets });
  } catch (error) {
    console.error("Erro ao buscar pets:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});

// ==========================================================
// ---> ✅ INÍCIO DA NOVA ROTA PARA ATUALIZAR PET <---
// ==========================================================
app.put("/pets/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const dadosAtualizados = req.body; // Contém { name, birthYear, etc. }

    if (!id) {
      return res.status(400).json({ sucesso: false, mensagem: "O ID do pet é obrigatório." });
    }

    const petRef = db.collection("pets").doc(id);
    const doc = await petRef.get();

    if (!doc.exists) {
      return res.status(404).json({ sucesso: false, mensagem: "Pet não encontrado." });
    }

    // O método 'update' do Firestore atualiza apenas os campos enviados no corpo
    await petRef.update(dadosAtualizados);

    console.log(`Dados do pet ${id} atualizados.`);
    res.status(200).json({ sucesso: true, mensagem: "Dados do pet atualizados com sucesso!" });

  } catch (error) {
    console.error("Erro ao atualizar dados do pet:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});
// ==========================================================
// ---> ✅ FIM DA NOVA ROTA <---
// ==========================================================

app.put("/pets/:id/vaccines", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { vaccines } = req.body;
    if (!vaccines || !Array.isArray(vaccines)) {
      return res
        .status(400)
        .json({ sucesso: false, mensagem: "A lista de vacinas é obrigatória." });
    }
    const petRef = db.collection("pets").doc(id);
    await petRef.update({ vaccines });
    console.log(`Vacinas do pet ${id} atualizadas.`);
    res
      .status(200)
      .json({ sucesso: true, mensagem: "Vacinas atualizadas com sucesso!" });
  } catch (error) {
    console.error("Erro ao atualizar vacinas:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});
app.delete("/pets/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ sucesso: false, mensagem: "O ID do pet é obrigatório." });
    }
    const petRef = db.collection("pets").doc(id);
    const doc = await petRef.get();
    if (!doc.exists) {
      return res.status(404).json({ sucesso: false, mensagem: "Pet não encontrado." });
    }
    await petRef.delete();
    console.log(`Pet com ID ${id} foi deletado.`);
    res.status(200).json({ sucesso: true, mensagem: "Pet deletado com sucesso!" });
  } catch (error) {
    console.error("Erro ao deletar pet:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});

// ROTAS DE PONTOS DE APOIO
app.get("/support-points", async (req: Request, res: Response) => {
  try {
    const pointsSnapshot = await db.collection("supportPoints").get();
    const points = pointsSnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        name: data.name,
        description: data.description,
        latitude: data.latitude,
        longitude: data.longitude,
        ownerId: data.ownerId,
        resources: data.resources || [],
        photoUrl: data.photoUrl || null,
        availability: data.availability || null,
        contact: data.contact || null,
      };
    });
    res.status(200).json({ sucesso: true, points });
  } catch (error) {
    console.error("Erro ao buscar pontos de apoio:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});
app.post("/support-points", async (req: Request, res: Response) => {
  try {
    const {
        name, description, latitude, longitude, ownerId,
        resources, photoUrl, availability, contact
    } = req.body;
    if (!name || !description || latitude == null || longitude == null || !ownerId) {
      return res.status(400).json({ sucesso: false, mensagem: "Campos principais são obrigatórios." });
    }
    const newPoint = await db.collection("supportPoints").add({
      name,
      description,
      latitude,
      longitude,
      ownerId,
      resources: resources || [],
      photoUrl: photoUrl || null,
      availability: availability || null,
      contact: contact || null,
      criadoEm: new Date(),
    });
    res.status(201).json({
      sucesso: true,
      mensagem: "Ponto de apoio criado com sucesso!",
      id: newPoint.id
    });
  } catch (error) {
    console.error("Erro ao criar ponto de apoio:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});
app.delete("/support-points/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;
    if (!id || !userId) {
      return res.status(400).json({ sucesso: false, mensagem: "ID do ponto e do usuário são obrigatórios." });
    }
    const pointRef = db.collection("supportPoints").doc(id);
    const doc = await pointRef.get();
    if (!doc.exists) {
      return res.status(404).json({ sucesso: false, mensagem: "Ponto de apoio não encontrado." });
    }
    const pointData = doc.data();
    if (pointData?.ownerId !== userId) {
      return res.status(403).json({ sucesso: false, mensagem: "Acesso negado. Você não tem permissão para excluir este ponto." });
    }
    await pointRef.delete();
    res.status(200).json({ sucesso: true, mensagem: "Ponto de apoio deletado com sucesso!" });
  } catch (error) {
    console.error("Erro ao deletar ponto de apoio:", error);
    res.status(500).json({ sucesso: false, mensagem: "Erro interno do servidor." });
  }
});


app.listen(port, () => {
  console.log(`Servidor rodando na porta ${port}`);
});